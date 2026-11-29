import { useState, useRef, useEffect } from 'react';
import { apiRequest } from '../api';

// Convert browser-specific recording formats to PCM WAV for Gemini.
async function toWav(blob) {
  const Context = window.AudioContext || window.webkitAudioContext;
  const context = new Context();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000);
    const source = offline.createBufferSource();
    source.buffer = decoded; source.connect(offline.destination); source.start();
    const samples = (await offline.startRendering()).getChannelData(0);
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const write = (offset, text) => { for (let i=0;i<text.length;i++) view.setUint8(offset+i,text.charCodeAt(i)); };
    write(0,'RIFF'); view.setUint32(4,36+samples.length*2,true); write(8,'WAVE');
    write(12,'fmt '); view.setUint32(16,16,true); view.setUint16(20,1,true);
    view.setUint16(22,1,true); view.setUint32(24,16000,true); view.setUint32(28,32000,true);
    view.setUint16(32,2,true); view.setUint16(34,16,true); write(36,'data');
    view.setUint32(40,samples.length*2,true);
    for(let i=0;i<samples.length;i++) { const v=Math.max(-1,Math.min(1,samples[i])); view.setInt16(44+i*2,v<0?v*32768:v*32767,true); }
    return new Blob([buffer],{type:'audio/wav'});
  } finally { await context.close(); }
}

export default function RecoveryChat({ consultationId }) {
  const [language, setLanguage] = useState('en');
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const [readAloud, setReadAloud] = useState(true);
  const recognition = useRef(null);
  const recorder = useRef(null);
  const stream = useRef(null);
  const player = useRef(null);
  const timer = useRef(null);
  const pending = useRef(false);
  const mounted = useRef(true);
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  function stopAudio() {
    window.speechSynthesis?.cancel();
    if (player.current) { player.current.pause(); player.current = null; }
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
      if (recognition.current) {
        recognition.current.onend = null;
        recognition.current.onresult = null;
        recognition.current.onerror = null;
        recognition.current.abort();
      }
      if (recorder.current) {
        recorder.current.onstop = null;
        if (recorder.current.state !== 'inactive') recorder.current.stop();
      }
      stream.current?.getTracks().forEach(t => t.stop());
      stopAudio();
    };
  }, []);

  function speak(message) {
    stopAudio();
    if (message.language === 'te') {
      if (!message.audio_base64) return;
      const audio = new Audio(`data:audio/mpeg;base64,${message.audio_base64}`);
      player.current = audio;
      audio.play().catch(() => { if (mounted.current) setError('Audio could not play. Try Listen again.'); });
      return;
    }
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    const utterance = new SpeechSynthesisUtterance(message.answer);
    utterance.lang = 'en-IN';
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  }

  function startEnglish() {
    if (!SpeechRecognition || recognition.current || pending.current) return;
    setError(''); stopAudio();
    const rec = new SpeechRecognition();
    rec.lang = 'en-IN'; rec.interimResults = false; rec.continuous = false;
    recognition.current = rec;
    rec.onresult = event => setQuestion(Array.from(event.results).map(r => r[0].transcript).join(' '));
    rec.onerror = () => setError('Could not hear you. Please try again or type your question.');
    rec.onend = () => { recognition.current = null; setListening(false); };
    try { rec.start(); setListening(true); }
    catch { recognition.current = null; setListening(false); setError('Microphone could not start.'); }
  }

  async function startTelugu() {
    if (pending.current || recorder.current) return;
    pending.current = true; setBusy(true); setError(''); stopAudio();
    let media;
    try {
      media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) { media.getTracks().forEach(t => t.stop()); return; }
      stream.current = media;
      const rec = new MediaRecorder(media);
      recorder.current = rec;
      const chunks = [];
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = async () => {
        clearTimeout(timer.current);
        recorder.current = null;
        media.getTracks().forEach(t => t.stop()); stream.current = null;
        if (!mounted.current) return;
        pending.current = true; setListening(false); setBusy(true);
        try {
          const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
          const form = new FormData();
          form.append('file', await toWav(blob), 'question.wav');
          const result = await apiRequest(`/consultations/${consultationId}/transcribe`, { method: 'POST', body: form });
          if (mounted.current) setQuestion(result.transcript);
        } catch (err) { if (mounted.current) setError(err.message); }
        finally { pending.current = false; if (mounted.current) setBusy(false); }
      };
      rec.start(); setListening(true);
      timer.current = setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, 30000);
    } catch { media?.getTracks().forEach(t => t.stop()); stream.current = null; recorder.current = null; if (mounted.current) setError('Microphone could not start. Please type your question.'); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }

  function stopListening() {
    if (recorder.current?.state === 'recording') recorder.current.stop();
    else recognition.current?.stop();
  }

  async function ask(event) {
    event.preventDefault();
    const text = question.trim();
    if (!text || pending.current || listening) return;
    pending.current = true; setBusy(true); setError(''); stopAudio();
    try {
      const result = await apiRequest(`/consultations/${consultationId}/ask`, {
        method: 'POST', body: JSON.stringify({ question: text, language, previous_questions: messages.slice(-6).map(m => m.english_question) })
      });
      if (!mounted.current) return;
      const message = { ...result, question: text };
      setMessages(old => [...old, message]); setQuestion('');
      if (result.voice_warning) setError(result.voice_warning);
      if (readAloud) speak(message);
    } catch (err) { if (mounted.current) setError(err.message); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }

  const canRecord = language === 'te' ? !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder) : !!SpeechRecognition;
  const te=language==='te';
  return <section className="recovery-card panel" aria-label="Recovery companion">
    <div className="section-heading"><h2>Ask EverHear</h2><div className="language-switch" aria-label="Answer language">{[['en','English'],['te','తెలుగు']].map(([code,label])=><button type="button" key={code} aria-pressed={language===code} disabled={busy||listening} onClick={()=>{stopAudio();setLanguage(code);setQuestion('');setError('');}}>{label}</button>)}</div></div>
    <p>{te?'మీ వైద్యుడు ఆమోదించిన సూచనల గురించి అడగండి.':'Ask a question about your approved care plan.'}</p>
    <form onSubmit={ask}>
      <div className="voice-area">
        {canRecord&&<button type="button" className={`mic-button ${listening?'listening':''}`} disabled={busy} onClick={listening?stopListening:te?startTelugu:startEnglish}><svg aria-hidden="true" width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">{listening?<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>:<><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></>}</svg><span>{listening?(te?'ఆపండి':'Stop recording'):(te?'మాట్లాడండి':'Tap to speak')}</span></button>}
        <p role="status">{busy?(te?'దయచేసి వేచి ఉండండి…':'Please wait…'):listening?(te?'వింటున్నాను…':'Listening…'):te?'మీ ప్రశ్న చెప్పండి':'Speak naturally, then check your question.'}</p>
      </div>
      <label htmlFor={`question-${consultationId}`}>{te?'మీ ప్రశ్న':'Your question (or type here)'}</label>
      <textarea id={`question-${consultationId}`} value={question} onChange={e=>setQuestion(e.target.value)} maxLength={1000} disabled={busy||listening} rows={3} placeholder={te?'నేను మందు ఎప్పుడు వేసుకోవాలి?':'When should I take my medicine?'}/>
      <button className="primary full" type="submit" disabled={busy||listening||!question.trim()}>{busy?'Please wait…':te?'ప్రశ్న అడగండి':'Ask question'}</button>
    </form>
    {!canRecord&&<p>Voice recording unavailable. You can type instead.</p>}
    {te&&<p className="muted">పంపే ముందు మీ ప్రశ్నను సరిచూసుకోండి. (Recording stops after 30 seconds.)</p>}
    {error&&<p role="alert">{error}</p>}
    <div className="audio-controls"><label className="check-label"><input type="checkbox" checked={readAloud} onChange={e=>{setReadAloud(e.target.checked);if(!e.target.checked)stopAudio();}} disabled={busy}/> {te?'జవాబును వినండి':'Read answers aloud'}</label><button className="secondary" type="button" onClick={stopAudio}>{te?'ఆడియో ఆపండి':'Stop audio'}</button></div>
    <div role="log" aria-live="polite" className="chat-log">{[...messages].reverse().map((m,i)=><article className="chat-message" key={messages.length - 1 - i}><p className="chat-question"><strong>You:</strong> {m.question}</p><div className="chat-answer"><strong>EverHear</strong><p>{m.answer}</p>{m.language==='te'&&<details><summary>Original English answer</summary><p>{m.english_answer}</p></details>}<button className="secondary" type="button" disabled={listening||busy||(m.language==='te'&&!m.audio_base64)} onClick={()=>speak(m)}>{m.language==='te'?'మళ్ళీ వినండి':'Listen again'}</button></div></article>)}</div>
    {messages.length>0&&<button className="secondary" type="button" disabled={busy||listening} onClick={()=>{setMessages([]);setQuestion('');setError('');stopAudio();}}>Clear conversation</button>}
    <p className="safety-note">{te?'కొత్త లక్షణాలు లేదా చికిత్స మార్పుల కోసం మీ వైద్యుడిని సంప్రదించండి. అత్యవసర పరిస్థితిలో వెంటనే వైద్య సహాయం పొందండి.':'For new symptoms or treatment changes, contact your doctor. In an emergency, seek emergency help.'}</p>
    <p className="demo-note">Demo only — fictional data. Telugu voice uses online services.</p>
  </section>;
}
