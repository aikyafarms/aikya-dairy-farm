import { useState } from 'react';
import './Backup.css';

export default function Backup() {
    const [message, setMessage] = useState('');

    function downloadBackup() {
        try {
            const data = {};

            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);

                if (key && key.startsWith('aikya-')) {
                    data[key] = localStorage.getItem(key);
                }
            }

            if (Object.keys(data).length === 0) {
                setMessage('No business data found.');
                return;
            }

            const backup = {
                application: 'Aikya Dairy Farm',
                version: 1,
                exportedAt: new Date().toISOString(),
                data
            };

            const blob = new Blob(
                [JSON.stringify(backup, null, 2)],
                { type: 'application/json' }
            );

            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');

            link.href = url;
            link.download =
                'aikya-data-backup-' +
                new Date().toISOString().replace(/[:.]/g, '-') +
                '.json';

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 1000);

            setMessage(
                'Backup generated successfully. Check your Downloads folder.'
            );
        } catch (error) {
            setMessage('Backup failed: ' + error.message);
        }
    }

    const modules = [
        'Customers',
        'Subscriptions',
        'Milk Orders',
        'Products and Stock',
        'Payments',
        'Deliveries',
        'Calendar Events',
        'Expenses'
    ];

    return (
        <div className="backup-container">
            <h2>Backup &amp; Restore</h2>

            <p>
                Protect your dairy farm business records.
            </p>

            <div className="backup-card">
                <h3>Download Business Data</h3>

                <p>
                    Export existing local business records
                    into a JSON backup file.
                </p>

                <div className="backup-modules">
                    {modules.map(module => (
                        <div key={module}>
                            {module}
                        </div>
                    ))}
                </div>

                <button
                    className="backup-button"
                    onClick={downloadBackup}
                >
                    Download Full Backup
                </button>

                {message && (
                    <p className="backup-message">
                        {message}
                    </p>
                )}
            </div>

            <div className="backup-warning">
                Keep your backup files in a secure location.
                They may contain customer and payment details.
            </div>
        </div>
    );
}
