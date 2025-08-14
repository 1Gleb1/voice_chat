import AgoraRTC from 'agora-rtc-sdk-ng';
import AgoraRTM from 'agora-rtm-sdk';
import './style.css';

import appid from '/appId';

const SERVER_URL = 'http://localhost:3000';
const token =
	'007eJxTYLigN/fp7dlzOe4/LZMT2ldo7lr2Xqj28IUQxg2tm07MTnRSYEhLtTQyMk5LNrAwNzBJMTZIMktJTEm2MDcxNDFINDE0tTKbm9EQyMgg5W7BysgAgSA+C0NuYmYeAwMAcpgeow==';
const rtcUid = Math.floor(Math.random() * 2032);
const rtmUid = String(Math.floor(Math.random() * 2032));

let roomId = 'main';

let audioTracks = {
	localAudioTrack: null,
	remoteAudioTracks: {},
};

let rtcClient;
let rtmClient;

const { RTM } = AgoraRTM;

let micMuted = true;

const initRtm = async name => {
	const tokenResp = await fetch(`${SERVER_URL}/rtm/${rtmUid}`);
	const { rtmToken } = await tokenResp.json();

	rtmClient = new RTM(appid, rtmUid);
	await rtmClient.login({ token: rtmToken });

	rtmClient.storage.setUserMetadata({
		name: name,
	});
	await rtmClient.subscribe(roomId);

	await rtmClient.publish(roomId, name || 'guest');

	rtmClient.addEventListener('message', () => handleMemberJoined(rtcUid, name));

	window.addEventListener('beforeunload', leaveRTMChannel);
};

const initRtc = async () => {
	rtcClient = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });

	rtcClient.on('user-published', handleUserPublished);
	rtcClient.on('user-left', handleUserLeft);

	await rtcClient.join(appid, roomId, token, rtcUid);
	audioTracks.localAudioTrack = await AgoraRTC.createMicrophoneAudioTrack({
		encoderConfig: {
			sampleRate: 48000,
			stereo: true,
			bitrate: 128,
		},
		AEC: false,
		AGC: false,
		ANS: false,
	});
	audioTracks.localAudioTrack.setMuted(micMuted);
	await rtcClient.publish(audioTracks.localAudioTrack);

	initVolumeIndicator();
};

const handleUserPublished = async (user, mediaType) => {
	await rtcClient.subscribe(user, mediaType);

	if (mediaType == 'audio') {
		audioTracks.remoteAudioTracks[user.uid] = [user.audioTrack];
		user.audioTrack.play();
	}
};

const handleUserLeft = async user => {
	delete audioTracks.remoteAudioTracks[user.uid];
	// document.getElementById(user.uid).remove();
};

let handleMemberJoined = async (MemberId, name) => {
	let newMember = `
  <div class="speaker user-rtc-${MemberId}" id="${name}">
      <p>${name}</p>
  </div>`;

	document.getElementById('members').insertAdjacentHTML('beforeend', newMember);
};

const initVolumeIndicator = async () => {
	AgoraRTC.setParameter('AUDIO_VOLUME_INDICATION_INTERVAL', 200);
	rtcClient.enableAudioVolumeIndicator();

	rtcClient.on('volume-indicator', volumes => {
		try {
			volumes.forEach(volume => {
				const { uid, level: levelVoice } = volume;
				let item = document.getElementsByClassName(`user-rtc-${uid}`)[0];
				if (!item) return;
				if (levelVoice > 50) {
					item.style.borderColor = '#00ff00';
				} else {
					item.style.borderColor = '#fff';
				}
			});
		} catch (error) {
			alert(error);
		}
	});
};

const toggleMic = async e => {
	if (micMuted) {
		e.target.src = 'icons/mic.svg';
		e.target.style.backgroundColor = 'invory';

		micMuted = false;
	} else {
		e.target.src = 'icons/mic-off.svg';
		e.target.style.backgroundColor = 'indianred';

		micMuted = true;
	}
	audioTracks.localAudioTrack.setMuted(micMuted);
};

let lobbyForm = document.getElementById('form');

const enterRoom = async e => {
	e.preventDefault();

	let displayName = e.target.displayname.value;

	initRtc();
	initRtm(displayName);

	lobbyForm.style.display = 'none';
	document.getElementById('room-header').style.display = 'flex';
};

let leaveRTMChannel = async () => {
	await rtmClient.unsubscribe(roomId);
	await rtmClient.logout();
};

let leaveRoom = async () => {
	audioTracks.localAudioTrack.stop();
	audioTracks.localAudioTrack.close();
	rtcClient.unpublish();
	rtcClient.leave();
	leaveRTMChannel(roomId);

	document.getElementById('form').style.display = 'block';
	document.getElementById('room-header').style.display = 'none';
	document.getElementById('members').innerHTML = '';
};

lobbyForm.addEventListener('submit', enterRoom);
document.getElementById('leave-icon').addEventListener('click', leaveRoom);
document.getElementById('mic-icon').addEventListener('click', toggleMic);
