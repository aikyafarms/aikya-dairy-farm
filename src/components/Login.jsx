import { useState } from 'react';
import { supabase } from '../lib/supabase';
import Brand from '../brand/Brand';
import './Login.css';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleLogin = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            const { error } = await supabase.auth.signInWithPassword({
                email: email.trim(),
                password
            });
            if (error) throw error;
        } catch (err) {
            setError(err.message || 'Unable to sign in');
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="login-page login-page--split">
            <section className="login-visual">
                <Brand inverse subtitle="Dairy farm" />
                <div className="login-story">
                    <p>From our farm to your home</p>
                    <h1>Rooted in nature.<br /><em>Delivered with love.</em></h1>
                    <div className="login-story-rule" />
                    <p>Premium farm-fresh buffalo milk.<br />Avanigadda &amp; Vijayawada.</p>
                </div>
            </section>
            <section className="login-container">
                <div className="login-card">
                    <p className="login-eyebrow">Administrator portal</p>
                    <h2>Welcome Back</h2>
                    <p>Sign in to manage your farm.</p>
                    <form onSubmit={handleLogin}>
                        <label htmlFor="admin-email">Email Address</label>
                        <input id="admin-email" type="email" placeholder="name@example.com" value={email}
                            onChange={e => setEmail(e.target.value)} autoComplete="username" required />
                        <label htmlFor="admin-password">Password</label>
                        <div className="password-wrapper">
                            <input id="admin-password" type={showPassword ? 'text' : 'password'}
                                placeholder="Enter your password" value={password}
                                onChange={e => setPassword(e.target.value)} autoComplete="current-password" required />
                            <button type="button" className="password-toggle" aria-pressed={showPassword}
                                onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button>
                        </div>
                        {error && <div className="login-error" role="alert">{error}</div>}
                        <button type="submit" className="login-button" disabled={loading}>{loading ? 'Signing in...' : 'Sign In'}</button>
                    </form>
                    <div className="login-security">Secure administrator access</div>
                    <div className="login-customer-link">Looking for your milk account? <a href="/customer">Customer portal</a></div>
                </div>
                <footer className="login-footer">© {new Date().getFullYear()} Aikya Farms</footer>
            </section>
        </main>
    );
}
