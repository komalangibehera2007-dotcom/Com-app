/* Configure Firebase Realtime Database in firebaseConfig before use.
   Each participant must explicitly press the camera button and grant browser permission. */
const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  databaseURL: "https://YOUR_PROJECT-default-rtdb.firebaseio.com",
  projectId: "YOUR_PROJECT",
  appId: "YOUR_FIREBASE_APP_ID"
};
const $ = id => document.getElementById(id);
let db, pc, localStream, roomRef, isCaller = false;
const rtcConfig = {iceServers:[{urls:"stun:stun.l.google.com:19302"}]};
function status(msg){$("status").textContent=msg;}
function initFirebase(){
  if(firebaseConfig.apiKey.startsWith("YOUR_")) throw new Error("पहले app.js में Firebase की config भरें।");
  if(!firebase.apps.length) firebase.initializeApp(firebaseConfig);
  db=firebase.database();
}
function makeCode(){return "FAM"+Math.random().toString(36).slice(2,8).toUpperCase();}
function setupPeer(){
  pc=new RTCPeerConnection(rtcConfig);
  pc.ontrack=e=>{$("remote").srcObject=e.streams[0];status("Live connection जुड़ गया है।");};
  pc.oniceconnectionstatechange=()=>{if(pc.iceConnectionState==="failed")status("कनेक्शन नहीं बना। दोबारा कोशिश करें।");};
  pc.onconnectionstatechange=()=>{if(["disconnected","failed","closed"].includes(pc.connectionState))status("कनेक्शन बंद हो गया।");};
}
async function enableCamera(){
  localStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user"},audio:true});
  $("local").srcObject=localStream;
  localStream.getTracks().forEach(t=>pc.addTrack(t,localStream));
}
async function createRoom(){
  try{
    initFirebase(); isCaller=true;
    const code=makeCode(); $("room").value=code; $("share").value=location.origin+location.pathname+"#"+code;
    roomRef=db.ref("rooms/"+code);
    await roomRef.remove(); setupPeer();
    const offerCandidates=roomRef.child("offerCandidates"), answerCandidates=roomRef.child("answerCandidates");
    pc.onicecandidate=e=>{if(e.candidate)offerCandidates.push(e.candidate.toJSON());};
    const offer=await pc.createOffer(); await pc.setLocalDescription(offer);
    await roomRef.child("offer").set({type:offer.type,sdp:offer.sdp});
    roomRef.child("answer").on("value",async snap=>{
      const answer=snap.val();
      if(answer && !pc.currentRemoteDescription) await pc.setRemoteDescription(new RTCSessionDescription(answer));
    });
    answerCandidates.on("child_added",s=>pc.addIceCandidate(new RTCIceCandidate(s.val())));
    $("camera").disabled=false; $("hangup").disabled=false;
    status("लिंक बन गया। दूसरे व्यक्ति को लिंक भेजें। दोनों तरफ कैमरा अनुमति देना ज़रूरी है।");
  }catch(e){status(e.message||"Room नहीं बन पाया।");}
}
async function joinRoom(){
  try{
    initFirebase(); isCaller=false;
    const code=$("room").value.trim().toUpperCase(); if(!code)throw new Error("Room code डालें।");
    roomRef=db.ref("rooms/"+code);
    const snap=await roomRef.child("offer").get(); if(!snap.exists())throw new Error("यह Room नहीं मिला या लिंक expire हो गया।");
    setupPeer();
    const offerCandidates=roomRef.child("offerCandidates"), answerCandidates=roomRef.child("answerCandidates");
    pc.onicecandidate=e=>{if(e.candidate)answerCandidates.push(e.candidate.toJSON());};
    offerCandidates.on("child_added",s=>pc.addIceCandidate(new RTCIceCandidate(s.val())));
    await pc.setRemoteDescription(new RTCSessionDescription(snap.val()));
    const answer=await pc.createAnswer(); await pc.setLocalDescription(answer);
    await roomRef.child("answer").set({type:answer.type,sdp:answer.sdp});
    $("share").value=location.origin+location.pathname+"#"+code;
    $("camera").disabled=false; $("hangup").disabled=false;
    status("Room जुड़ गया। अपना कैमरा चालू करने के लिए बटन दबाएँ।");
  }catch(e){status(e.message||"Room से जुड़ नहीं पाए।");}
}
$("create").onclick=createRoom;
$("join").onclick=joinRoom;
$("camera").onclick=async()=>{try{if(!pc)throw new Error("पहले Room बनाएँ या जुड़ें।");await enableCamera();$("camera").disabled=true;status("आपका कैमरा चालू है।");}catch(e){status(e.message||"कैमरा चालू नहीं हुआ। HTTPS और camera permission जाँचें।");}};
$("copy").onclick=async()=>{if(!$("share").value)return;try{await navigator.clipboard.writeText($("share").value);status("लिंक कॉपी हो गया।");}catch(e){$("share").select();status("लिंक चुन लिया है—Copy करें।");}};
$("hangup").onclick=async()=>{if(localStream)localStream.getTracks().forEach(t=>t.stop());if(pc)pc.close();if(roomRef&&isCaller)await roomRef.remove();$("local").srcObject=null;$("remote").srcObject=null;pc=null;localStream=null;$("camera").disabled=true;$("hangup").disabled=true;status("कॉल बंद कर दी गई।");};
if(location.hash.length>1){$("room").value=decodeURIComponent(location.hash.slice(1));}
