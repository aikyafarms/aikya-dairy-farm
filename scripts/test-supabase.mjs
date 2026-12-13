import { createClient } from '@supabase/supabase-js';

const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
    throw new Error('Missing Supabase configuration');
}

const supabase = createClient(url, key, {
    auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
    }
});

const expected = {
    customers: 3,
    products: 5,
    subscriptions: 3,
    orders: 2,
    order_items: 4,
    payments: 1,
    deliveries: 3,
    expenses: 2,
    calendar_events: 0
};

let failures = 0;

console.log('\n=== ANONYMOUS API TEST ===');

for (const table of Object.keys(expected)) {

    const { data, count, error, status } = await supabase
        .from(table)
        .select('id', { count: 'exact' })
        .limit(1);

    const denied =
        (status === 401 || status === 403)
        && error?.code === '42501';

    const empty =
        !error &&
        status === 200 &&
        count === 0 &&
        Array.isArray(data) &&
        data.length === 0;

    const passed = denied || empty;

    console.log(
        table.padEnd(20),
        passed ? 'PASS: No access' : 'FAIL',
        '| HTTP:', status,
        '| Code:', error?.code ?? 'NONE',
        '| Count:', count,
        '| Message:', error?.message ?? 'NONE'
    );

    if (!passed) failures++;
}

console.log('\n=== ADMINISTRATOR API TEST ===');

const { error: loginError } =
    await supabase.auth.signInWithPassword({
        email: process.env.TEST_ADMIN_EMAIL,
        password: process.env.TEST_ADMIN_PASSWORD
    });

if (loginError) {
    console.error('Login failed:', loginError.message);
    process.exit(1);
}

console.log('Administrator login: SUCCESS');

try {
    const { data: isAdmin, error: roleError } =
        await supabase.rpc('is_admin');

    if (roleError || isAdmin !== true) {
        throw new Error('Administrator verification failed');
    }

    console.log('Administrator role: VERIFIED');

    let total = 0;

    for (const [table, expectedCount] of
        Object.entries(expected)) {

        const { count, error } = await supabase
            .from(table)
            .select('*', {
                count: 'exact',
                head: true
            });

        if (error) {
            console.log(table, 'FAILED:', error.message);
            failures++;
            continue;
        }

        total += count;

        const passed = count === expectedCount;

        console.log(
            table.padEnd(20),
            'Records:', count,
            passed ? 'PASS' : 'FAIL'
        );

        if (!passed) failures++;
    }

    console.log('\nTotal records:', total);
} finally {
    await supabase.auth.signOut();
}

console.log('Failed checks:', failures);
console.log(
    'API VALIDATION:',
    failures === 0 ? 'PASSED' : 'FAILED'
);

process.exitCode = failures === 0 ? 0 : 1;
