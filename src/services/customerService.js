import {
    getRecords,
    getRecordById,
    getRecordCount,
    createRecord,
    updateRecord
} from './database';
import {validDate} from '../domain/business';

// Convert database fields into frontend-compatible fields
function mapCustomer(row) {
    return {
        id: row.id,
        userId: row.user_id ?? null,
        portalCity: row.portal_city ?? null,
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

// Validate and convert customer form fields
function mapCustomerPayload(customer) {
    const name = String(customer.name ?? '').trim();
    const phone = String(customer.phone ?? '').trim();
    const address = String(customer.address ?? '').trim();
    const quantity = Number(customer.quantity);
    const rate = Number(customer.rate);

    if (!name) {
        throw new Error('Customer name is required');
    }

    if (!/^[0-9]{10}$/.test(phone)) {
        throw new Error('Enter a valid 10-digit mobile number');
    }

    if (!address) {
        throw new Error('Delivery address is required');
    }

    if (!Number.isFinite(quantity) || quantity < 0.25) {
        throw new Error('Invalid milk quantity');
    }

    if (!Number.isFinite(rate) || rate < 1 ||
        !Number.isSafeInteger(Math.round(rate * 100))) {
        throw new Error('Invalid milk rate');
    }

    if (!validDate(customer.startDate)) {
        throw new Error('Valid subscription start date is required');
    }

    return {
        name,
        phone,
        address,
        quantity,
        rate_paise: Math.round(rate * 100),
        start_date: customer.startDate
    };
}

// Register a new customer
export async function createCustomer(customer) {
    const payload = {
        ...mapCustomerPayload(customer),
        status: 'Active'
    };

    const record = await createRecord('customers', payload);

    return mapCustomer(record);
}

// Update customer details
export async function updateCustomer(id, customer) {
    const {name, phone, address} = mapCustomerPayload(customer);
    const payload = {name, phone, address};

    const record = await updateRecord('customers', id, payload);

    return mapCustomer(record);
}

// Change customer status
export async function updateCustomerStatus(id, status) {
    const allowedStatuses = ['Active', 'Inactive', 'Paused'];

    if (!allowedStatuses.includes(status)) {
        throw new Error('Invalid customer status');
    }

    const record = await updateRecord('customers', id, {
        status
    });

    return mapCustomer(record);
}

// Deactivate customer without deleting historical records
export async function deactivateCustomer(id) {
    return updateCustomerStatus(id, 'Inactive');
}
