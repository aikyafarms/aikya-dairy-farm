import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Login from './Login';

export default function AuthGuard({ children }) {

    const [auth, setAuth] = useState({
        ready: false,
        session: null
    });

    const [verification, setVerification] = useState({
        userId: null,
        status: 'checking',
        error: ''
    });

    const session = auth.session;
    const userId = session?.user?.id ?? null;

    // Initialize authentication session
    useEffect(() => {
        let active = true;

        const { data: { subscription } } =
            supabase.auth.onAuthStateChange(
                (event, currentSession) => {
                    if (!active) return;

                    setAuth({
                        ready: true,
                        session: currentSession
                    });

                    if (!currentSession) {
                        setVerification({
                            userId: null,
                            status: 'checking',
                            error: ''
                        });
                    }
                }
            );

        return () => {
            active = false;
            subscription.unsubscribe();
        };
    }, []);

    // Verify administrator permissions
    useEffect(() => {
        let active = true;

        if (!userId) return;

        setVerification({
            userId,
            status: 'checking',
            error: ''
        });

        async function verifyAdmin() {
            try {
                const { data, error } = await supabase
                    .from('profiles')
                    .select('role')
                    .eq('id', userId)
                    .single();

                if (!active) return;

                if (error) throw error;

                if (data?.role !== 'admin') {
                    setVerification({
                        userId,
                        status: 'denied',
                        error: 'Administrator access required.'
                    });

                    return;
                }

                setVerification({
                    userId,
                    status: 'authorized',
                    error: ''
                });

            } catch (err) {
                if (!active) return;

                console.error(
                    'Administrator verification failed:',
                    err
                );

                setVerification({
                    userId,
                    status: 'denied',
                    error: 'Unable to verify administrator access.'
                });
            }
        }

        verifyAdmin();

        return () => {
            active = false;
        };
    }, [userId]);

    // Logout
    async function logout() {
        const { error } = await supabase.auth.signOut();

        if (error) {
            window.alert(
                'Logout failed. Please try again.'
            );
        }
    }

    // Wait for authentication initialization
    if (!auth.ready) {
        return (
            <div className="login-page">
                <h3>Initializing authentication...</h3>
            </div>
        );
    }

    // Display login when no session exists
    if (!session) {
        return <Login />;
    }

    // Wait for administrator verification
    if (
        verification.userId !== userId ||
        verification.status === 'checking'
    ) {
        return (
            <div className="login-page">
                <h3>Verifying secure access...</h3>
            </div>
        );
    }

    // Reject unauthorized users
    if (verification.status !== 'authorized') {
        return (
            <div className="login-page">
                <div className="login-card">
                    <h2>Access Denied</h2>
                    <p>{verification.error}</p>

                    <button
                        className="login-button"
                        onClick={logout}
                    >
                        Sign Out
                    </button>
                </div>
            </div>
        );
    }

    // Display protected application
    return children({ session, logout });
}
