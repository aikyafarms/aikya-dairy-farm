// Keep provider details out of user-facing errors and avoid account enumeration.
export function authErrorFeedback(error) {
  const code = error?.code;
  if (code === 'email_not_confirmed') return { message: 'Your email is not verified yet. Open the confirmation email (check Spam too), then sign in. You can request a new confirmation email below.', confirmationNeeded: true };
  if (code === 'invalid_credentials') return { message: 'Email or password is incorrect. If you registered recently, verify your email first.', confirmationNeeded: false };
  if (code === 'otp_expired') return { message: 'This confirmation link has expired. Request a new confirmation email below.', confirmationNeeded: true };
  if (code === 'weak_password') return { message: 'Choose a stronger password with at least 8 characters.', confirmationNeeded: false };
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || error?.status === 429) return { message: 'Too many attempts. Please wait a few minutes before trying again.', confirmationNeeded: false };
  if (code === 'email_address_not_authorized' || code === 'smtp_error') return { message: 'We could not send the confirmation email. Contact Aikya Farms for assistance.', confirmationNeeded: false };
  if (code === 'signup_disabled' || code === 'email_provider_disabled') return { message: 'New account registration is temporarily unavailable. Contact Aikya Farms.', confirmationNeeded: false };
  return { message: 'Unable to complete authentication. Please try again, or contact Aikya Farms if the problem continues.', confirmationNeeded: false };
}

export function customerAuthRedirect(location) {
  // Cloudflare Pages serves /customer; local Vite serves /customer.html.
  const path = location.pathname === '/customer.html' ? '/customer.html' : '/customer';
  return location.origin + path;
}

export function confirmationLinkError(location) {
  const search = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  const code = hash.get('error_code') || search.get('error_code');
  return code ? authErrorFeedback({ code }) : null;
}
