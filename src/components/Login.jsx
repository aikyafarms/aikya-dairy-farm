
import { useState } from 'react';
import { supabase } from '../lib/supabase';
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
            const { error } =
                await supabase.auth.signInWithPassword({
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
        <div className="login-page">
            <div className="login-container">

                <div className="login-brand">
                    <div className="login-logo">🥛</div>
                    <h1>AIKYA DAIRY FARM</h1>
                    <p>Farm Management System</p>
                </div>

                <div className="login-card">
                    <h2>Welcome Back</h2>
                    <p>Sign in to manage your dairy farm</p>

                    <form onSubmit={handleLogin}>

                        <label>Email Address</label>
                        <input
                            type="email"
                            placeholder="Enter your email"
                            value={email}
                            onChange={(e) =>
                                setEmail(e.target.value)
                            }
                            autoComplete="username"
                            required
                        />

                        <label>Password</label>

                        <div className="password-wrapper">
                            <input
                                type={showPassword
                                    ? 'text'
                                    : 'password'}
                                placeholder="Enter your password"
                                value={password}
                                onChange={(e) =>
                                    setPassword(e.target.value)
                                }
                                autoComplete="current-password"
                                required
                            />

                            <button
                                type="button"
                                className="password-toggle"
                                onClick={() =>
                                    setShowPassword(!showPassword)
                                }
                            >
                                {showPassword ? 'Hide' : 'Show'}
                            </button>
                        </div>

                        {error && (
                            <div className="login-error" role="alert">
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            className="login-button"
                            disabled={loading}
                        >
                            {loading
                                ? 'Signing in...'
                                : 'Sign In'}
                        </button>

                    </form>

                    <div className="login-security">
                        🔒 Secure Administrator Access
                    </div>
                </div>

                <div className="login-footer">
                    © 2026 Aikya Dairy Farm.
                    All rights reserved.
                </div>

            </div>
        </div>
    );
}
