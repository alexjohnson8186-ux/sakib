const firebaseConfig = {
  apiKey: "AIzaSyAYYhSc9tQ6d_HZEhcadWX7Cfk0DxDv6Cg",
  authDomain: "https://firebaseapp.com",
  projectId: "web-app-57078",
  storageBucket: "web-app-57078.firebasestorage.app",
  messagingSenderId: "124436346896",
  appId: "1:124436346896:web:e7559a8b54c6c9a548f295",
  measurementId: "G-9PRJ3HY996"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const ADMIN_PIN = "1234";
let selectedApp = null;

// DOM Elements
const publicSection = document.getElementById("publicSection");
const adminSection = document.getElementById("adminSection");
const appList = document.getElementById("appList");
const adminAppList = document.getElementById("adminAppList");
const payModal = document.getElementById("payModal");

// Load saved GitHub Settings
window.addEventListener("DOMContentLoaded", () => {
  const t = localStorage.getItem("ios_gh_token");
  const r = localStorage.getItem("ios_gh_repo");
  if (t) document.getElementById("ghToken").value = t;
  if (r) document.getElementById("ghRepo").value = r;
  if (t && r) {
    document.getElementById("ghStatus").textContent = "✅ GitHub সেটআপ করা আছে (" + r + ")";
  }
});

// Save GitHub Settings
document.getElementById("saveGhBtn").addEventListener("click", () => {
  const t = document.getElementById("ghToken").value.trim();
  const r = document.getElementById("ghRepo").value.trim();
  if (!t || !r) return alert("⚠️ Token এবং username/repo-name দুটিই দিন!");
  localStorage.setItem("ios_gh_token", t);
  localStorage.setItem("ios_gh_repo", r);
  document.getElementById("ghStatus").textContent = "✅ GitHub সেটিংস সেভ হয়েছে!";
});

// Admin Panel Open / Close
document.getElementById("adminOpenBtn").addEventListener("click", () => {
  const pin = prompt("Admin PIN দিন (ডিফল্ট: 1234):");
  if (pin === ADMIN_PIN) {
    publicSection.classList.add("hidden");
    adminSection.classList.remove("hidden");
    loadAdminApps();
  } else if (pin !== null) {
    alert("❌ ভুল পিন!");
  }
});

document.getElementById("adminCloseBtn").addEventListener("click", () => {
  adminSection.classList.add("hidden");
  publicSection.classList.remove("hidden");
});

// GitHub API Upload Helper
async function pushToGitHub(repo, token, filePath, base64Content, commitMsg) {
  const url = `https://github.com{repo}/contents/${filePath}`;
  let sha = null;
  const checkRes = await fetch(url, { headers: { Authorization: `token ${token}` } });
  if (checkRes.ok) {
    const existing = await checkRes.json();
    sha = existing.sha;
  }
  const body = { message: commitMsg, content: base64Content };
  if (sha) body.sha = sha;

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `token ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.message || "GitHub আপলোড ব্যর্থ হয়েছে");
  }
  return await res.json();
}

// Direct .IPA Upload & Auto-Generate manifest.plist
document.getElementById("uploadBtn").addEventListener("click", () => {
  const token = localStorage.getItem("ios_gh_token");
  const repo = localStorage.getItem("ios_gh_repo");
  if (!token || !repo) return alert("⚠️ আগে উপরে ১ নম্বর বক্সে GitHub Token ও Repo সেভ করুন!");

  const name = document.getElementById("appName").value.trim();
  const bundleId = document.getElementById("bundleId").value.trim() || "com.legacy.iosapp";
  const desc = document.getElementById("appDesc").value.trim();
  const price = Number(document.getElementById("appPrice").value);
  const status = document.getElementById("appStatus").value;
  const fileInput = document.getElementById("ipaFileInput");
  const progressEl = document.getElementById("uploadProgress");
  const uploadBtn = document.getElementById("uploadBtn");

  if (!name || !price || !fileInput.files.length) {
    return alert("⚠️ অ্যাপের নাম, দাম এবং .IPA ফাইল সিলেক্ট করুন!");
  }

  const file = fileInput.files[0];
  if (file.size > 45 * 1024 * 1024) {
    return alert("⚠️ সরাসরি ব্রাউজার আপলোডের জন্য ফাইল সাইজ ৪৫ MB-এর নিচে হতে হবে।");
  }

  uploadBtn.disabled = true;
  progressEl.style.color = "#fbbf24";
  progressEl.textContent = "⏳ .IPA ফাইল প্রস্তুত করা হচ্ছে...";

  const reader = new FileReader();
  reader.onload = async function(e) {
    try {
      const base64Ipa = e.target.result.split(",")[1];
      const timestamp = Date.now();
      const safeName = name.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase();
      const ipaPath = `apps/${safeName}_${timestamp}.ipa`;
      const plistPath = `apps/${safeName}_${timestamp}.plist`;

      progressEl.textContent = "⏳ ১/৩: GitHub-এ .IPA ফাইল আপলোড হচ্ছে (অপেক্ষা করুন)...";
      await pushToGitHub(repo, token, ipaPath, base64Ipa, `Upload ${name} IPA`);

      const rawIpaUrl = `https://githubusercontent.com{repo}/main/${ipaPath}`;
      const rawPlistUrl = `https://githubusercontent.com{repo}/main/${plistPath}`;

      progressEl.textContent = "⏳ ২/৩: iPhone-এর জন্য manifest.plist তৈরি হচ্ছে...";
      const plistXml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://apple.com">
<plist version="1.0">
<dict>
  <key>items</key>
  <array>
    <dict>
      <key>assets</key>
      <array>
        <dict>
          <key>kind</key>
          <string>software-package</string>
          <key>url</key>
          <string>${rawIpaUrl}</string>
        </dict>
      </array>
      <key>metadata</key>
      <dict>
        <key>bundle-identifier</key>
        <string>${bundleId}</string>
        <key>bundle-version</key>
        <string>1.0</string>
        <key>kind</key>
        <string>software</string>
        <key>title</key>
        <string>${name}</string>
      </dict>
    </dict>
  </array>
</dict>
</plist>`;

      const base64Plist = btoa(unescape(encodeURIComponent(plistXml)));
      await pushToGitHub(repo, token, plistPath, base64Plist, `Create manifest for ${name}`);

      progressEl.textContent = "⏳ ৩/৩: ওয়েবসাইটে পাবলিশ হচ্ছে...";
      await db.collection("apps").add({
        name,
        desc,
        price,
        plistUrl: rawPlistUrl,
        status,
        createdAt: new Date().toISOString()
      });

      progressEl.style.color = "#34d399";
      progressEl.textContent = "✅ সফলভাবে .IPA আপলোড এবং পাবলিশ হয়েছে!";
      document.getElementById("appName").value = "";
      document.getElementById("appDesc").value = "";
      document.getElementById("appPrice").value = "";
      fileInput.value = "";
    } catch (err) {
      progressEl.style.color = "#f87171";
      progressEl.textContent = "❌ এরর: " + err.message;
    } finally {
      uploadBtn.disabled = false;
    }
  };
  reader.readAsDataURL(file);
});

// Load Public Apps (Only Published)
db.collection("apps").where("status", "==", "published").onSnapshot(snap => {
  if (snap.empty) {
    appList.innerHTML = "<div class='card'><p class='center-msg'>বর্তমানে কোনো পাবলিশ করা অ্যাপ নেই।</p></div>";
    return;
  }
  appList.innerHTML = "";
  snap.forEach(doc => {
    const d = doc.data();
    const card = document.createElement("div");
    card.className = "card app-row";
    card.innerHTML = `
      <div class="app-info">
        <h3>${d.name}</h3>
        <p>${d.desc || ""}</p>
        <span class="price-tag">৳ ${d.price}</span>
      </div>
      <button type="button" class="btn">Buy & Install</button>
    `;
    card.querySelector("button").addEventListener("click", () => {
      openPayModal({ id: doc.id, ...d });
    });
    appList.appendChild(card);
  });
});

// Payment Modal Controls
function openPayModal(app) {
  selectedApp = app;
  document.getElementById("modalTitle").textContent = app.name;
  document.getElementById("modalPriceText").textContent = "পেমেন্ট পরিমাণ: " + app.price + " টাকা";
  document.getElementById("trxInput").value = "";
  document.getElementById("payStatus").textContent = "";
  document.getElementById("verifyBtnBox").classList.remove("hidden");
  document.getElementById("installBtnBox").classList.add("hidden");
  payModal.classList.remove("hidden");
}

document.getElementById("closeModalBtn").addEventListener("click", () => {
  payModal.classList.add("hidden");
});

// Auto Payment Verification
document.getElementById("verifyPayBtn").addEventListener("click", async () => {
  const trx = document.getElementById("trxInput").value.trim().toUpperCase();
  const statusEl = document.getElementById("payStatus");
  if (!trx) {
    statusEl.style.color = "#fbbf24";
    statusEl.textContent = "⚠️ TrxID লিখুন!";
    return;
  }

  statusEl.style.color = "#fbbf24";
  statusEl.textContent = "⏳ পেমেন্ট যাচাই করা হচ্ছে...";
  const payRef = db.collection("payments").doc(trx);
  const doc = await payRef.get();

  if (!doc.exists) {
    statusEl.style.color = "#f87171";
    statusEl.textContent = "❌ এই TrxID পাওয়া যায়নি! কিছুক্ষণ পর আবার চেষ্টা করুন।";
    return;
  }
  const payData = doc.data();
  if (payData.used === true) {
    statusEl.style.color = "#f87171";
    statusEl.textContent = "❌ এই TrxID ইতিমধ্যে ব্যবহার করা হয়েছে!";
    return;
  }
  if (Number(payData.amount) < Number(selectedApp.price)) {
    statusEl.style.color = "#f87171";
    statusEl.textContent = `❌ কম টাকা পাঠানো হয়েছে! প্রয়োজন ৳${selectedApp.price}, পাওয়া গেছে ৳${payData.amount}`;
    return;
  }

  await payRef.update({
    used: true,
    appId: selectedApp.id,
    usedAt: new Date().toISOString()
  });

  statusEl.style.color = "#34d399";
  statusEl.textContent = "✅ পেমেন্ট সফল! নিচের বাটনে চাপ দিয়ে ইনস্টল করুন (Safari ব্রাউজার ব্যবহার করুন)।";
  document.getElementById("verifyBtnBox").classList.add("hidden");
  document.getElementById("installLink").href = "itms-services://?action=download-manifest&url=" + encodeURIComponent(selectedApp.plistUrl);
  document.getElementById("installBtnBox").classList.remove("hidden");
});

// Load Admin App Management List
function loadAdminApps() {
