import test from 'node:test';import assert from 'node:assert/strict';
import{ROLES}from'../supabase/functions/job-ingest/config.mjs';
import{compileRoles,classifyRole}from'../supabase/functions/job-ingest/lib.mjs';
const roles=compileRoles(ROLES),terms=text=>String(text).toLowerCase().match(/[a-z0-9]+/g)||[];
const examples={'it-support':'IT Support Specialist','database-administrator':'Database Administrator',
 'solutions-architect':'Solutions Architect','security-engineer':'Security Engineer',
 'sap-consultant':'SAP Consultant','embedded-engineer':'Embedded Engineer','ux-ui-designer':'UX Designer',
 'technical-program-manager':'Technical Program Manager','it-auditor':'IT Auditor'};
for(const[id,title]of Object.entries(examples))test(`${id}: query must not require a canonical title to contain every alias`,()=>{
 const role=roles.find(role=>role.id===id);assert.ok(role);const words=new Set(terms(title));
 assert.ok(terms(role.query).every(word=>words.has(word)),`${role.query} would exclude ${title} when all terms are required`);
 assert.equal(classifyRole(title,roles),id);
});
test('query correction does not change title aliases or role precedence',()=>{
 for(const[title,id]of [['Helpdesk Analyst','it-support'],['Oracle DBA','database-administrator'],['Cloud Architect','cloud-engineer'],
 ['Penetration Tester','security-engineer'],['ERP Consultant','sap-consultant'],['Firmware Engineer','embedded-engineer'],
 ['UI Designer','ux-ui-designer'],['TPM - Infrastructure','technical-program-manager'],['GRC Analyst','it-auditor'],
 ['Data Engineer - Cloud Architecture','data-engineer']])assert.equal(classifyRole(title,roles),id,title);
});
