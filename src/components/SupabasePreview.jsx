import { useState } from 'react';
import {loadOperationsPreview} from '../services/operationsPreview';
import {auditOperations} from '../domain/operationsAudit';
import { getCustomersWithSubscriptions } from '../services/subscriptionService';

export default function SupabasePreview() {
    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [loaded, setLoaded] = useState(false);
    const [audit,setAudit]=useState(null),[checking,setChecking]=useState(false),[auditError,setAuditError]=useState('');
    async function checkOperations(){
      setChecking(true);setAuditError('');setAudit(null);
      try{setAudit(auditOperations(localStorage,await loadOperationsPreview()))}
      catch(e){setAuditError(e.message||'Unable to compare records.')}
      finally{setChecking(false)}
    }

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
            <div className="operations-audit">
              <h3>Remaining cloud migration — read-only check</h3>
              <p>Compare the original browser records with existing Supabase data before migration. No changes are made.</p>
              <button className="primary-btn" disabled={checking} onClick={checkOperations}>{checking?'Checking…':'Compare browser and cloud records'}</button>
              {auditError&&<p role="alert">{auditError}</p>}
              {audit&&<><div className="table-wrap"><table><thead><tr>{['Module','Browser','Cloud','Matched','Different','Browser only','Cloud only'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{audit.map(r=><tr key={r.label}><td>{r.label}</td>{r.error?<><td colSpan={6}>{r.error}</td></>:<><td>{r.missing?'None saved':r.local}</td><td>{r.cloud}</td><td>{r.matched}</td><td>{r.changed}</td><td>{r.localOnly}</td><td>{r.cloudOnly}</td></>}</tr>)}</tbody></table></div>
                <p>Matches compare existing IDs and mapped business fields, not every database column. A different or unmatched record requires review. Export a backup before migration; do not delete or overwrite either source.</p></>}
            </div>
        </section>
    );
}
