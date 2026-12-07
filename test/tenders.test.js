import test from 'node:test';
import assert from 'node:assert/strict';
import {remaining,reminders,checklist} from '../lib/tenders.js';
const doc={id:'1',name:'ISO 22000',holder:'Mecitoğlu Grup',kind:'ISO',expiry:'2026-12-20',file:{id:'x'}};
test('reminders only active ISO, TSE, mastery documents with date',()=>{assert.equal(remaining('2026-12-20','2026-12-07'),13);assert.deepEqual(reminders([doc,{...doc,kind:'Diğer'},{...doc,archived:true},{...doc,expiry:''}], '2026-12-07').map(x=>x.days),[13]);assert.equal(reminders([{...doc,expiry:'2026-12-01'}],'2026-12-07')[0].days,-6)});
test('matches holder, name and tender date without implying final approval',()=>{const t={requirements:['ISO 22000','TSE'],applicant:'Mecitoğlu Grup',date:'2026-12-20'};assert.deepEqual(checklist(t,[doc]).map(x=>x.status),['review','missing']);assert.equal(checklist({...t,date:'2026-12-21'},[doc])[0].status,'expired');assert.equal(checklist({...t,applicant:'Başka firma'},[doc])[0].status,'missing');assert.equal(checklist(t,[{...doc,archived:true}])[0].status,'missing')});
