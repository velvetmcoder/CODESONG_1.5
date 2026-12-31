import { App } from './app.js';
const fail = e => { console.error(e); const m = document.querySelector('main'); if (m && !m.children.length) m.textContent = 'CODESONG 2.0 could not start: ' + e.message; };
if (!window.AudioContext && !window.webkitAudioContext) fail(new Error('this browser has no Web Audio support. Use a current Chrome or Edge.'));
else { const app = window.codesong = new App(); app.start().catch(fail); }
