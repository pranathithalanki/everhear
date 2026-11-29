import { useState, useEffect } from 'react';
import LoginPage from './pages/LoginPage';
import { apiRequest } from './api';
import PatientPage from './pages/PatientPage';
import DoctorPage from './pages/DoctorPage';
import './App.css';

export default function App() {
  const [user,setUser]=useState(null);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    async function checkSession(){
      try { if(sessionStorage.getItem('token')) setUser(await apiRequest('/auth/me')); }
      catch { sessionStorage.removeItem('token'); }
      finally { setLoading(false); }
    }
    checkSession();
  },[]);
  async function handleLogout(){
    try { await apiRequest('/auth/logout',{method:'POST'}); }
    catch(error){ console.error(error.message); }
    finally { sessionStorage.removeItem('token'); setUser(null); }
  }
  if(loading) return <main className="shell" role="status">Loading EverHear…</main>;
  if(!user) return <LoginPage onLogin={setUser}/>;
  return <>
    <header className="topbar"><div className="topbar-inner"><div className="brand"><span className="brand-mark" aria-hidden="true">✳</span> EverHear</div><div className="account"><span>{user.name}</span><button className="secondary" onClick={handleLogout}>Sign out</button></div></div></header>
    <main className={`shell ${user.role==='doctor'?'wide':''}`}>
      <p className="demo-note">Demo only · Use fictional medical data. Live AI features require a configured Gemini API key.</p>
      {user.role==='doctor' && <DoctorPage/>}
      {user.role==='patient' && <PatientPage/>}
    </main>
  </>;
}
