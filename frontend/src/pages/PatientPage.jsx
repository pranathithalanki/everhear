import { useState,useEffect,useRef } from 'react';
import { apiRequest } from '../api';
import SpeechRecognizer from '../components/SpeechRecognizer';
import RecoveryChat from '../components/RecoveryChat';

function Fields({item,fields}){return <dl className="plan-fields">{fields.map(([key,label])=>item[key]&&<div key={key}><dt>{label}</dt><dd>{item[key]}</dd></div>)}</dl>}
function Items({title,items,warning=false}){return items?.length>0&&<section className={`panel ${warning?'warning-panel':''}`}><h3>{title}</h3><ul>{items.map((item,i)=><li key={i}>{item}</li>)}</ul></section>}
function Plan({plan}){return <div className="plan-stack">
  {plan.condition&&<p className="condition">Condition: {plan.condition}</p>}
  <Items title="When to seek help" items={plan.warning_signs} warning/>
  <section className="panel"><h3>Medicines</h3>{!plan.medications?.length&&<p>No medicines listed.</p>}{plan.medications?.map((m,i)=><article className="medicine" key={i}><h4>{m.name}</h4><Fields item={m} fields={[["strength","Strength"],["dosage","How much"],["timing","When"],["frequency","How often"],["duration","For how long"],["meal_relation","With food"],["purpose","Purpose"],["before","Before"],["after","After"],["missed_dose","Missed dose"]]}/>{m.steps?.length>0&&<ol>{m.steps.map((s,j)=><li key={j}>{s}</li>)}</ol>}</article>)}</section>
  <section className="panel"><h3>Care instructions</h3>{!plan.care_instructions?.length&&<p>No care activities listed.</p>}{plan.care_instructions?.map((m,i)=><article className="medicine" key={i}><h4>{m.activity}</h4><Fields item={m} fields={[["timing","When"],["frequency","How often"],["duration","For how long"],["method","How"],["purpose","Purpose"],["before","Before"],["after","After"]]}/>{m.steps?.length>0&&<ol>{m.steps.map((s,j)=><li key={j}>{s}</li>)}</ol>}</article>)}</section>
  <Items title="What to avoid" items={plan.precautions}/>{plan.follow_up&&<section className="panel"><h3>Next doctor visit</h3><p>{plan.follow_up}</p></section>}<Items title="Other instructions" items={plan.additional_instructions}/>
</div>}
const statusLabels={approved:'Approved',pending:'Waiting for doctor',rejected:'Not approved'};
export default function PatientPage(){
  const [doctors,setDoctors]=useState([]),[selectedDoctor,setSelectedDoctor]=useState(''),[consultations,setConsultations]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[approvedPlan,setApprovedPlan]=useState(null),[planLoading,setPlanLoading]=useState(false),[activeConsultation,setActiveConsultation]=useState(null),[consultationBusy,setConsultationBusy]=useState(false),[screen,setScreen]=useState('home');
  const lock=useRef(false);
  async function loadDashboard(){setLoading(true);setError('');try{const [d,c]=await Promise.all([apiRequest('/doctors'),apiRequest('/consultations')]);setDoctors(d);setConsultations(c);setSelectedDoctor(old=>old|| (d.length===1?d[0].id:''));}catch(e){setError(e.message);}finally{setLoading(false);}}
  useEffect(()=>{loadDashboard();},[]);
  async function refreshConsultations(){setError('');try{setConsultations(await apiRequest('/consultations'));}catch(e){setError(e.message);throw e;}}
  async function openPlan(id){if(lock.current)return;lock.current=true;setPlanLoading(true);setError('');setApprovedPlan(null);setActiveConsultation(id);try{const data=await apiRequest(`/consultations/${id}`);if(data.status!=='approved'||!data.approved_plan)throw new Error('Care plan has not been approved yet.');setApprovedPlan(data.approved_plan);setScreen('detail');}catch(e){setError(e.message);}finally{lock.current=false;setPlanLoading(false);}}
  function navigate(next){setScreen(next);setApprovedPlan(null);setActiveConsultation(null);setError('');}
  const approved=consultations.filter(c=>c.status==='approved');
  const visible=screen==='ask'?approved:consultations;
  const active=consultations.find(c=>c.id===activeConsultation);
  if(loading)return <p role="status">Loading your care plans…</p>;
  return <div className="patient-dashboard">
    {screen!=='home'&&<button className="secondary back" disabled={consultationBusy||planLoading} onClick={()=>navigate('home')}>← Home</button>}
    {error&&<p role="alert">{error}</p>}
    {screen==='home'&&<><div className="page-intro"><h1>How can we help you?</h1><p>Your doctor's guidance, whenever you need it.</p></div><div className="home-actions"><button className="home-action hero-action" onClick={()=>approved.length===1?openPlan(approved[0].id):navigate('ask')} disabled={planLoading}><span className="action-symbol" aria-hidden="true"><Mic/></span><span><strong>Ask EverHear</strong><small>Speak a question about your recovery</small><small>English · తెలుగు</small></span></button><button className="home-action" onClick={()=>navigate('plans')} disabled={planLoading}><span className="action-symbol" aria-hidden="true">▤</span><span><strong>My care plans</strong><small>Read your doctor's instructions</small></span></button><button className="home-action" onClick={()=>navigate('new')} disabled={planLoading}><span className="action-symbol" aria-hidden="true">＋</span><span><strong>New consultation</strong><small>Record your doctor's visit</small></span></button></div></>}
    {screen==='new'&&<section className="panel"><h1>New consultation</h1><label htmlFor="doctor">Choose your doctor</label><select id="doctor" value={selectedDoctor} disabled={consultationBusy} onChange={e=>setSelectedDoctor(e.target.value)}><option value="">Choose a doctor</option>{doctors.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>{!doctors.length&&<p>No doctors available.</p>}{selectedDoctor&&<SpeechRecognizer key={selectedDoctor} doctorId={selectedDoctor} onSubmitted={refreshConsultations} onBusyChange={setConsultationBusy}/>}</section>}
    {(screen==='plans'||screen==='ask')&&<><div className="section-heading"><h1>{screen==='ask'?'Choose a care plan':'My care plans'}</h1><button className="secondary" disabled={planLoading} onClick={loadDashboard}>Refresh</button></div>{!visible.length&&<p>{screen==='ask'?'Your doctor must approve a care plan before you can ask questions.':'No consultations yet.'}</p>}<div className="plan-stack">{visible.map(c=><article className="panel consultation" key={c.id}><div className="section-heading"><h3>{c.doctor_name}</h3><span className={`status ${c.status}`}>{statusLabels[c.status]||c.status}</span></div><p>{c.created_at}</p>{c.status==='pending'&&<p>Your doctor is reviewing your care plan.</p>}{c.status==='rejected'&&<p>Reason: {c.rejection_reason}</p>}{c.status==='approved'&&<button className="primary" disabled={planLoading} onClick={()=>openPlan(c.id)}>{screen==='ask'?'Ask about this plan':'Open care plan'}</button>}</article>)}</div></>}
    {planLoading&&<p role="status">Opening your care plan…</p>}
    {screen==='detail'&&approvedPlan&&<><div className="page-intro"><h1>Your approved care plan</h1><p>{active?.doctor_name} · {active?.created_at}</p></div><RecoveryChat key={activeConsultation} consultationId={activeConsultation}/><details className="plan-details" open><summary>Read your doctor's instructions</summary><Plan plan={approvedPlan}/></details><button className="secondary" onClick={()=>navigate('plans')}>Back to all care plans</button></>}
  </div>;
}
function Mic(){return <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg>}
