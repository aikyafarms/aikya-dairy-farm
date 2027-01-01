import { getRecords } from './database';
import { getCustomers } from './customerService';

// Convert database subscription into frontend format
function mapSubscription(row) {
    return {
        id: row.id,
        customerId: row.customer_id,
        status: row.status,
        quantity: Number(row.quantity),
        rate: Number(row.rate_paise) / 100,
        frequency: row.frequency,
        slot: row.slot,
        effective: row.effective_date,
        endDate: row.end_date ?? ''
    };
}

// Retrieve all subscription records
export async function getSubscriptions() {
    const subscriptions = [];
    const pageSize = 100;
    let page = 1;

    while (true) {
        const result = await getRecords('subscriptions', {
            page,
            pageSize
        });

        subscriptions.push(
            ...result.records.map(mapSubscription)
        );

        if (subscriptions.length >= result.total) {
            break;
        }

        if (result.records.length === 0) {
            throw new Error('Incomplete subscription retrieval');
        }

        page++;
    }

    return subscriptions;
}

// Retrieve customers with their subscription history
export async function getCustomersWithSubscriptions() {
    const [customers, subscriptions] = await Promise.all([
        getCustomers(),
        getSubscriptions()
    ]);

    const plansByCustomer = new Map();

    for (const subscription of subscriptions) {
        const key = String(subscription.customerId);

        if (!plansByCustomer.has(key)) {
            plansByCustomer.set(key, []);
        }

        plansByCustomer.get(key).push(subscription);
    }

    return customers.map(customer => ({
        ...customer,
        plans: (
            plansByCustomer.get(String(customer.id)) ?? []
        ).sort((a, b) =>
            a.effective.localeCompare(b.effective)
        )
    }));
}

// Retrieve subscription history for one customer
export async function getCustomerSubscriptions(customerId) {
    const subscriptions = await getSubscriptions();

    return subscriptions
        .filter(subscription =>
            String(subscription.customerId) === String(customerId)
        )
        .sort((a, b) =>
            a.effective.localeCompare(b.effective)
        );
}
