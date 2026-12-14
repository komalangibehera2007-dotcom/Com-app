/* Family Cam Connect - consent-based 1:1 WebRTC calling.
   Add your Firebase web config below before deployment. */
const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  databaseURL: "https://YOUR_PROJECT-default-rtdb.firebaseio.com",
  projectId: "YOUR_PROJECT",
  appId: "YOUR_FIREBASE_APP_ID"
};

const $ = id => document.getElementById(id);
let auth, db, pc = null, stream = null, roomRef = null, role = null, roomCode = null;
let answerListener = null, offerListener = null, candidateListener = null;
let pendingCandidates = [], ended = false;

const rtc = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
function msg(id, value) { const el = $(id); if (el) el.textContent = value; }
function ready() {
  if (firebaseConfig.apiKey.startsWith("YOUR_")) {
    throw new Error("Firebase सेटअप बाकी है। पहले Firebase Web App config जोड़ें।");
  }
  if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
  auth = firebase.auth();
  db = firebase.database();
}
function makeCode() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return [...bytes].map(x => x.toString(16).padStart(2, "0")).join("");
}
function showAdmin() {
  role = "admin";
  $("adminLogin").hidden = true;
  $("guestPanel").hidden = true;
  $("adminPanel").hidden = false;
}
function showGuest() {
  role = "guest";
  $("adminLogin").hidden = true;
  $("adminPanel").hidden = true;
  $("guestPanel").hidden = false;
}
async function startMedia(localId) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("कैमरा के लिए HTTPS वेबसाइट और समर्थित ब्राउज़र जरूरी है।");
  }
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: true });
  $(localId).srcObject = stream;
}
function addRemoteCandidate(candidate) {
  if (!pc || !candidate) return;
  if (!pc.remoteDescription) { pendingCandidates.push(candidate); return; }
  pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(err => console.warn("ICE candidate:", err));
}
async function flushCandidates() {
  const queued = pendingCandidates.splice(0);
  for (const candidate of queued) {
    if (pc && pc.remoteDescription) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(err => console.warn("ICE candidate:", err));
    }
  }
}
function listenCandidates(path) {
  candidateListener = path;
  roomRef.child(path).on("child_added", snap => addRemoteCandidate(snap.val()));
}
function makePeer(remoteVideoId) {
  pc = new RTCPeerConnection(rtc);
  pc.ontrack = event => {
    const video = $(remoteVideoId);
    if (video) video.srcObject = event.streams[0];
    if (role === "admin") msg("remoteState", "LIVE");
  };
  pc.oniceconnectionstatechange = () => {
    if (!pc) return;
    if (pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
      msg(role === "admin" ? "adminStatus" : "guestStatus", "कॉल कनेक्ट हो गई है।");
    } else if (["failed", "disconnected"].includes(pc.iceConnectionState)) {
      msg(role === "admin" ? "adminStatus" : "guestStatus", "नेटवर्क कनेक्शन टूट गया। दोबारा कोशिश करें।");
    }
  };
  stream.getTracks().forEach(track => pc.addTrack(track, stream));
}
function cleanupPeer() {
  ended = true;
  pendingCandidates = [];
  if (stream) stream.getTracks().forEach(track => track.stop());
  if (pc) pc.close();
  stream = null; pc = null;
  if (roomRef && candidateListener) roomRef.child(candidateListener).off();
  if (roomRef && answerListener) roomRef.child("answer").off("value", answerListener);
  if (roomRef && offerListener) roomRef.child("offer").off("value", offerListener);
  candidateListener = answerListener = offerListener = null;
  ["local", "remote", "guestLocal", "guestRemote"].forEach(id => {
    const video = $(id); if (video) video.srcObject = null;
  });
}
async function adminCreate() {
  try {
    if (!auth?.currentUser || auth.currentUser.isAnonymous) throw new Error("पहले Admin Login करें।");
    if (roomRef) await roomRef.remove().catch(() => {});
    roomCode = makeCode();
    roomRef = db.ref("rooms/" + roomCode);
    await roomRef.set({
      createdAt: firebase.database.ServerValue.TIMESTAMP,
      adminUid: auth.currentUser.uid,
      state: "waiting"
    });
    $("share").value = location.href.split("#")[0] + "#" + roomCode;
    $("shareArea").hidden = false;
    $("camera").disabled = false;
    $("hangup").disabled = false;
    msg("adminStatus", "लिंक तैयार है। अब Start my camera दबाएँ और अनुमति दें। Guest लिंक खोलकर इंतज़ार कर सकता है।");
  } catch (error) { msg("adminStatus", error.message); }
}
async function adminCamera() {
  try {
    if (!roomRef) throw new Error("पहले Guest Link बनाएँ।");
    await startMedia("local");
    $("localState").textContent = "ON";
    makePeer("remote");
    pc.onicecandidate = event => {
      if (event.candidate) roomRef.child("adminCandidates").push(event.candidate.toJSON());
    };
    listenCandidates("guestCandidates");
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await roomRef.child("offer").set({ type: offer.type, sdp: offer.sdp });
    answerListener = snapshot => {
      const answer = snapshot.val();
      if (answer && pc && !pc.currentRemoteDescription) {
        pc.setRemoteDescription(new RTCSessionDescription(answer))
          .then(flushCandidates)
          .catch(error => msg("adminStatus", error.message));
      }
    };
    roomRef.child("answer").on("value", answerListener);
    $("camera").disabled = true;
    msg("adminStatus", "कैमरा चालू है। Guest के Join करने का इंतज़ार है।");
  } catch (error) { msg("adminStatus", error.message || "कैमरा चालू नहीं हुआ।"); }
}
function waitForOffer() {
  return new Promise((resolve, reject) => {
    let timeout;
    const finish = (error, value) => {
      clearTimeout(timeout);
      if (roomRef && offerListener) roomRef.child("offer").off("value", offerListener);
      offerListener = null;
      error ? reject(error) : resolve(value);
    };
    offerListener = snapshot => { if (snapshot.exists()) finish(null, snapshot.val()); };
    roomRef.child("offer").on("value", offerListener, error => finish(error));
    timeout = setTimeout(() => finish(new Error("Admin ने अभी कैमरा शुरू नहीं किया। कृपया Admin के शुरू करने के बाद फिर Join करें।")), 120000);
  });
}
async function guestJoin() {
  try {
    if (!roomCode) throw new Error("Guest link सही नहीं है।");
    ready();
    if (!auth.currentUser) await auth.signInAnonymously();
    roomRef = db.ref("rooms/" + roomCode);
    const room = await roomRef.get();
    if (!room.exists()) throw new Error("यह लिंक उपलब्ध नहीं है या समाप्त हो चुका है।");
    msg("guestStatus", "कैमरा और माइक्रोफोन की अनुमति दें…");
    await startMedia("guestLocal");
    $("guestVideoArea").hidden = false;
    makePeer("guestRemote");
    pc.onicecandidate = event => {
      if (event.candidate) roomRef.child("guestCandidates").push(event.candidate.toJSON());
    };
    listenCandidates("adminCandidates");
    msg("guestStatus", "Admin के कैमरा शुरू करने का इंतज़ार है…");
    const offer = await waitForOffer();
    if (!pc) throw new Error("कॉल बंद कर दी गई।");
    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    await flushCandidates();
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await roomRef.child("answer").set({ type: answer.type, sdp: answer.sdp });
    $("guestJoin").disabled = true;
    msg("guestStatus", "कॉल कनेक्ट हो रही है…");
  } catch (error) {
    cleanupPeer();
    msg("guestStatus", error.message || "कॉल में शामिल नहीं हो पाए।");
  }
}
async function endCall() {
  cleanupPeer();
  if (role === "admin" && roomRef) await roomRef.remove().catch(() => {});
  $("camera").disabled = true;
  $("hangup").disabled = true;
  $("guestJoin").disabled = false;
  if (role === "admin") {
    $("localState").textContent = "OFF";
    $("remoteState").textContent = "WAITING";
    $("shareArea").hidden = true;
    msg("adminStatus", "कॉल बंद कर दी गई। नया लिंक बनाने के लिए Create guest link दबाएँ।");
    roomRef = null; roomCode = null;
  } else {
    $("guestVideoArea").hidden = true;
    msg("guestStatus", "आप कॉल से बाहर आ गए हैं।");
  }
}
async function login() {
  try {
    ready();
    const email = $("email").value.trim();
    const password = $("password").value;
    if (!email || password.length < 6) throw new Error("सही Email और कम से कम 6 अक्षर का Password डालें।");
    await auth.signInWithEmailAndPassword(email, password);
  } catch (error) { msg("loginStatus", error.message); }
}
$("login").onclick = login;
$("logout").onclick = () => auth.signOut();
$("create").onclick = adminCreate;
$("camera").onclick = adminCamera;
$("hangup").onclick = endCall;
$("guestJoin").onclick = guestJoin;
$("guestHangup").onclick = endCall;
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("share").value);
    msg("adminStatus", "लिंक कॉपी हो गया।");
  } catch {
    $("share").select();
    msg("adminStatus", "लिंक चुनें और Copy करें।");
  }
};
(async () => {
  roomCode = location.hash.slice(1);
  if (roomCode) { showGuest(); return; }
  try {
    ready();
    auth.onAuthStateChanged(user => {
      if (user && !user.isAnonymous) showAdmin();
      else {
        $("adminPanel").hidden = true;
        $("adminLogin").hidden = false;
      }
    });
  } catch (error) { msg("loginStatus", error.message); }
})();
