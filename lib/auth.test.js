import test from 'node:test';
import assert from 'node:assert/strict';
import {validPassword,token,authorized} from './auth.js';
test('admin credentials and signed session',()=>{process.env.ADMIN_PASSWORD='test-password-123456789';process.env.ADMIN_SESSION_SECRET='a'.repeat(64);assert.equal(validPassword('test-password-123456789','mecitogluadmin'),true);assert.equal(validPassword('test-password-123456789','other'),false);assert.equal(validPassword('incorrect','mecitogluadmin'),false);assert.equal(authorized({headers:{cookie:'mg_session='+token()}}),true);assert.equal(authorized({headers:{}}),false);});
