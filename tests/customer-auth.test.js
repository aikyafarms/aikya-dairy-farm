import test from 'node:test';
import assert from 'node:assert/strict';
import { authErrorFeedback, customerAuthRedirect, confirmationLinkError } from '../src/customer/authFeedback.js';

test('email not confirmed explains confirmation and resend', () => {
  const result=authErrorFeedback({code:'email_not_confirmed'});
  assert.equal(result.confirmationNeeded,true);
  assert.match(result.message,/email is not verified/i);
});
test('login and rate-limit errors are useful but do not expose raw provider details', () => {
  assert.match(authErrorFeedback({code:'invalid_credentials'}).message,/incorrect/i);
  assert.match(authErrorFeedback({status:429}).message,/wait/i);
  assert.doesNotMatch(authErrorFeedback({message:'private provider message'}).message,/private provider message/);
});
test('redirect URL is exact and does not include tokens, query strings, or fragments', () => {
  assert.equal(customerAuthRedirect({origin:'https://customer-portal.aikya-dairy-farm.pages.dev',pathname:'/customer',hash:'#access_token=secret'}),'https://customer-portal.aikya-dairy-farm.pages.dev/customer');
  assert.equal(customerAuthRedirect({origin:'http://localhost:5173',pathname:'/customer.html'}),'http://localhost:5173/customer.html');
});
test('expired confirmation link suggests resend', () => {
  assert.equal(confirmationLinkError({search:'',hash:'#error_code=otp_expired'}).confirmationNeeded,true);
  assert.equal(confirmationLinkError({search:'',hash:''}),null);
});
