import { useState } from 'react';
import { apiRequest } from '../api';
export default function LoginPage({onLogin}) {
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  async function handleLogin(event){
    event.preventDefault(); setLoading(true); setError('');
    try { const data=await apiRequest('/auth/login',{method:'POST',body:JSON.stringify({email,password})}); sessionStorage.setItem('token',data.token); onLogin(data.user); }
    catch(error){setError(error.message);}
    finally{setLoading(false);}
  }
  return <main className="login-screen"><div className="login-intro"><div className="brand"><span className="brand-mark" aria-hidden="true">✳</span> EverHear</div><h1>Care that stays with you.</h1><p>Your doctor's instructions, whenever you need them.</p></div><section className="panel login-panel"><h2>Sign in</h2><form onSubmit={handleLogin}><label htmlFor="email">Email</label><input id="email" type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/><label htmlFor="password">Password</label><input id="password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/><button className="primary full" disabled={loading}>{loading?'Signing in…':'Sign in'}</button>{error&&<p role="alert">{error}</p>}</form><p className="demo-note">Demo only. Please use fictional medical data.</p></section></main>;
}
