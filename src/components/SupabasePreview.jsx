import { useState } from 'react';
import { getCustomersWithSubscriptions } from '../services/subscriptionService';

export default function SupabasePreview() {
    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [loaded, setLoaded] = useState(false);

    async function loadData() {
        setLoading(true);
        setError('');
        setLoaded(false);
        setCustomers([]);

        try {
            const records =
                await getCustomersWithSubscriptions();

            setCustomers(records);
            setLoaded(true);
        } catch (err) {
            setError(
                err.message || 'Unable to load Supabase data'
            );
        } finally {
            setLoading(false);
        }
    }

    const subscriptionCount = customers.reduce(
        (total, customer) =>
            total + (customer.plans || []).length,
        0
    );

    return (
        <section className="panel">
            <h2>Supabase Data Preview</h2>

            <p>
                Read-only database validation.
                Existing local data remains unchanged.
            </p>

            <button
                className="primary-btn"
                onClick={loadData}
                disabled={loading}
            >
                {loading ? 'Loading...' : 'Load Supabase Data'}
            </button>

            {error && (
                <p role="alert" style={{ color: 'red' }}>
                    {error}
                </p>
            )}

            {loaded && (
                <>
                    <p style={{ color: 'green' }}>
                        Supabase data loaded successfully.
                    </p>

                    <h3>Total Customers: {customers.length}</h3>
                    <h3>Total Subscriptions: {subscriptionCount}</h3>

                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Customer</th>
                                    <th>Quantity</th>
                                    <th>Rate/L</th>
                                    <th>Status</th>
                                    <th>Subscriptions</th>
                                </tr>
                            </thead>

                            <tbody>
                                {customers.map(customer => (
                                    <tr key={customer.id}>
                                        <td>{customer.name}</td>
                                        <td>{customer.quantity} L</td>
                                        <td>₹{customer.rate}</td>
                                        <td>{customer.status}</td>
                                        <td>
                                            {(customer.plans || []).length}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </section>
    );
}
