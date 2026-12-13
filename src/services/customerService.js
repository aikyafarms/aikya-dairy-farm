import {
    getRecords,
    getRecordById,
    getRecordCount
} from './database';

// Convert database fields into frontend-compatible fields
function mapCustomer(row) {
    return {
        id: row.id,
        name: row.name,
        phone: row.phone,
        address: row.address ?? '',
        quantity: Number(row.quantity),
        rate: Number(row.rate_paise) / 100,
        startDate: row.start_date,
        status: row.status
    };
}

// Retrieve all customers
export async function getCustomers() {
    const customers = [];
    const pageSize = 100;
    let page = 1;

    while (true) {
        const result = await getRecords('customers', {
            page,
            pageSize
        });

        customers.push(
            ...result.records.map(mapCustomer)
        );

        if (customers.length >= result.total) {
            break;
        }

        if (result.records.length === 0) {
            throw new Error('Incomplete customer retrieval');
        }

        page++;
    }

    return customers;
}

// Retrieve a customer by ID
export async function getCustomerById(id) {
    const record = await getRecordById('customers', id);

    return mapCustomer(record);
}

// Retrieve total customer count
export async function getCustomerCount() {
    return getRecordCount('customers');
}
