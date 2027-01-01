import { supabase } from '../lib/supabase';

const ALLOWED_TABLES = new Set([
    'customers',
    'products',
    'subscriptions',
    'orders',
    'order_items',
    'payments',
    'deliveries',
    'expenses',
    'calendar_events'
]);

function validateTable(table) {
    if (!ALLOWED_TABLES.has(table)) {
        throw new Error(`Invalid database table: ${table}`);
    }
}

// Verify administrator access
export async function verifyAdministrator() {
    const { data, error } = await supabase.rpc('is_admin');

    if (error) {
        throw new Error(error.message);
    }

    if (data !== true) {
        throw new Error('Administrator access required');
    }

    return true;
}

// Retrieve records with pagination
export async function getRecords(
    table,
    { page = 1, pageSize = 100 } = {}
) {
    validateTable(table);

    if (
        !Number.isSafeInteger(page) ||
        !Number.isSafeInteger(pageSize) ||
        page < 1 ||
        pageSize < 1 ||
        pageSize > 1000
    ) {
        throw new Error('Invalid pagination settings');
    }

    await verifyAdministrator();

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, error, count } = await supabase
        .from(table)
        .select('*', { count: 'exact' })
        .order('id', { ascending: true })
        .range(from, to);

    if (error) {
        throw new Error(`${table}: ${error.message}`);
    }

    return {
        records: data ?? [],
        total: count ?? 0,
        page,
        pageSize
    };
}

// Retrieve a single record
export async function getRecordById(table, id) {
    validateTable(table);
    await verifyAdministrator();

    const { data, error } = await supabase
        .from(table)
        .select('*')
        .eq('id', id)
        .single();

    if (error) {
        throw new Error(`${table}: ${error.message}`);
    }

    return data;
}

// Retrieve total record count
export async function getRecordCount(table) {
    validateTable(table);
    await verifyAdministrator();

    const { count, error } = await supabase
        .from(table)
        .select('id', {
            count: 'exact',
            head: true
        });

    if (error) {
        throw new Error(`${table}: ${error.message}`);
    }

    return count ?? 0;
}

// Create a new database record
export async function createRecord(table, payload) {
    validateTable(table);
    await verifyAdministrator();

    const { data, error } = await supabase
        .from(table)
        .insert(payload)
        .select()
        .single();

    if (error) {
        throw new Error(`${table}: ${error.message}`);
    }

    return data;
}

// Update an existing database record
export async function updateRecord(table, id, payload) {
    validateTable(table);
    await verifyAdministrator();

    const uuid = typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    if (table === 'customers' ? (!Number.isSafeInteger(id) || id <= 0) : (!uuid && (!Number.isSafeInteger(id) || id <= 0))) {
        throw new Error('Invalid record ID');
    }

    const { data, error } = await supabase
        .from(table)
        .update(payload)
        .eq('id', id)
        .select()
        .single();

    if (error) {
        throw new Error(`${table}: ${error.message}`);
    }

    return data;
}
