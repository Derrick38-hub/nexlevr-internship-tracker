import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function loadTs(path, mocks = {}, globals = {}) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const compiledModule = { exports: {} };
  new Function('require', 'module', 'exports', ...Object.keys(globals), output)(specifier => Object.hasOwn(mocks, specifier) ? mocks[specifier] : require(specifier), compiledModule, compiledModule.exports, ...Object.values(globals));
  return compiledModule.exports;
}
const constants = loadTs('lib/admin.ts');
// Database contract is intentionally independent of application constants.
const databaseStatuses = ['Pending', 'Accepted', 'Rejected'];
const sample = { id: 'fictional-1', full_name: 'Fictional Applicant', email: 'test@example.com', domain: 'Web Development', status: 'Pending', created_at: '2026-12-20T00:00:00Z' };
const checkViolation = {code:'23514',message:'new row for relation "applications" violates check constraint "fictional_status_check"',details:'Fictional failing-row data that must never be disclosed'};
function harness(options = {}) {
  const rows = (options.rows ?? [sample]).map(row => ({...row}));
  const calls = { queries: [], auth: [], clientOptions: null };
  const client = {
    auth: { getUser: async token => {
      calls.auth.push(token);
      return {data:{user: options.authError ? null : {id: options.userId ?? constants.ADMIN_UID}}, error: options.authError ?? null};
    } },
    schema: name => { assert.equal(name, 'public'); return client; },
    from: name => {
      assert.equal(name, 'applications');
      const recorded = { filters: [], order: [] };
      calls.queries.push(recorded);
      function filteredRows() {
        let result = rows.filter(row => recorded.filters.every(([column,value]) => row[column] === value));
        if (recorded.search) {
          const pattern = recorded.search.match(/^full_name\.ilike\."%(.*)%",email/);
          assert.ok(pattern);
          const search = pattern[1].replace(/\\([\\%_"])/g, '$1').toLowerCase();
          result = result.filter(row => row.full_name.toLowerCase().includes(search) || row.email.toLowerCase().includes(search));
        }
        return result;
      }
      const query = {
        select: (columns, config) => { recorded.columns = columns; recorded.head = config?.head; return query; },
        eq: (column, value) => { recorded.filters.push([column, value]); return query; },
        or: filter => { recorded.search = filter; return query; },
        order: (column, config) => { recorded.order.push([column, config]); return query; },
        range: (from, to) => { recorded.range = [from, to]; return query; },
        update: patch => { recorded.patch = patch; return query; },
        maybeSingle: async () => {
          if (options.databaseError) return {data:null,error:options.databaseError};
          if (!databaseStatuses.includes(recorded.patch.status)) return {data:null,error:checkViolation};
          const match = filteredRows()[0];
          if (options.zeroUpdated || !match) return {data:null,error:null};
          Object.assign(match, recorded.patch);
          return {data:{...match},error:null};
        },
        then: (resolve, reject) => {
          let result = filteredRows();
          const count = result.length;
          for (const [column,config] of [...recorded.order].reverse()) {
            result = result.toSorted((a,b) => (a[column] < b[column] ? -1 : a[column] > b[column] ? 1 : 0) * (config.ascending ? 1 : -1));
          }
          if (recorded.range) result = result.slice(recorded.range[0],recorded.range[1]+1);
          return Promise.resolve({data:recorded.head ? null : result.map(row => ({...row})),count,error:options.databaseError ?? null}).then(resolve,reject);
        },
      };
      return query;
    },
  };
  const server = loadTs('lib/admin-server.ts', {
    'server-only': {}, './admin': constants,
    './supabase-config': {getPublicSupabaseConfig: () => ({url:'https://example.supabase.co',key:'sb_publishable_test'})},
    '@supabase/supabase-js': {createClient: (_url, _key, config) => {calls.clientOptions = config; return client;}},
  });
  const route = loadTs('app/api/admin/applications/route.ts', {'@/lib/admin':constants,'@/lib/admin-server':server});
  return {calls,server,route,rows};
}
function request(path = '', init = {}) {
  return new Request(`http://localhost/api/admin/applications${path}`, {headers:{Authorization:'Bearer fictional-token'}, ...init});
}
function patch(body) { return request('', {method:'PATCH',body:JSON.stringify(body)}); }

test('canonical statuses match the case-sensitive database contract', () => {
  assert.deepEqual(constants.APPLICATION_STATUSES,databaseStatuses);
  for (const status of databaseStatuses) assert.equal(constants.isApplicationStatus(status),true);
  for (const status of ['pending','accepted','rejected','PENDING',' Accepted ']) assert.equal(constants.isApplicationStatus(status),false);
});
test('anonymous reads and writes are rejected before any database query', async () => {
  for (const method of ['GET','PATCH']) {
    const h = harness();
    const response = await h.route[method](request('', {method, headers:{}}));
    assert.equal(response.status,401);
    assert.equal(h.calls.queries.length,0);
    assert.equal(h.calls.auth.length,0);
    assert.match(response.headers.get('cache-control'), /no-store/);
  }
});
test('authenticated users with a different UID cannot read or update applications', async () => {
  for (const method of ['GET','PATCH']) {
    const h = harness({userId:'unauthorized-user'});
    const response = await h.route[method](request('',{method}));
    assert.equal(response.status,403);
    assert.equal(h.calls.queries.length,0);
  }
});
test('expired and unverifiable sessions fail closed', async () => {
  for (const [status,expected] of [[401,401],[503,503]]) {
    const h = harness({authError:{status}});
    assert.equal((await h.route.GET(request())).status,expected);
    assert.equal(h.calls.queries.length,0);
  }
});
test('the verified JWT is forwarded by the actual Supabase SDK to both Auth and PostgREST', async () => {
  const calls = [];
  const server = loadTs('lib/admin-server.ts', {
    'server-only':{}, './admin':constants,
    './supabase-config':{getPublicSupabaseConfig:() => ({url:'https://example.supabase.co',key:'sb_publishable_test'})},
  }, {fetch:async (input,init) => {
    const url = String(input);
    calls.push({url,token:new Headers(init.headers).get('Authorization'),cache:init.cache});
    const body = url.includes('/auth/v1/user') ? {id:constants.ADMIN_UID,aud:'authenticated',role:'authenticated',email:'test@example.com'} : [];
    return Response.json(body);
  }});
  const client = await server.requireAdmin(request());
  const result = await client.schema('public').from('applications').select('id');
  assert.equal(result.error,null);
  assert.equal(calls.length,2);
  assert.ok(calls[0].url.includes('/auth/v1/user'));
  assert.ok(calls[1].url.includes('/rest/v1/applications'));
  for (const call of calls) {
    assert.equal(call.token,'Bearer fictional-token');
    assert.equal(call.cache,'no-store');
  }
});
test('server clients do not persist or refresh sessions', async () => {
  const h = harness();
  await h.server.requireAdmin(request());
  assert.deepEqual(h.calls.auth,['fictional-token']);
  assert.equal(h.calls.clientOptions.auth.persistSession,false);
  assert.equal(h.calls.clientOptions.auth.autoRefreshToken,false);
});
test('regression: two Pending records produce Total 2 and Pending 2', async () => {
  const h = harness({rows:[sample,{...sample,id:'fictional-2'}]});
  const result = await (await h.route.GET(request())).json();
  assert.deepEqual(result.counts,{total:2,Pending:2,Accepted:0,Rejected:0});
  assert.equal(result.applications.length,2);
  assert.deepEqual(h.calls.queries.slice(2).map(query => query.filters),[[['status','Pending']],[['status','Accepted']],[['status','Rejected']]]);
});
test('filtered reads paginate and sort newest first while counts remain global', async () => {
  const h = harness({rows:Array.from({length:27},(_,i) => ({...sample,id:`fictional-${i+1}`}))});
  const response = await h.route.GET(request('?domain=Web%20Development&status=Pending&search=Fictional&page=2'));
  assert.equal(response.status,200);
  const body = await response.json();
  assert.equal(body.applications.length,2);
  assert.deepEqual(body.counts,{total:27,Pending:27,Accepted:0,Rejected:0});
  const first = h.calls.queries[0];
  assert.deepEqual(first.range,[25,49]);
  assert.deepEqual(first.order,[['created_at',{ascending:false}],['id',{ascending:false}]]);
  assert.deepEqual(first.filters,[['domain','Web Development'],['status','Pending']]);
  assert.equal(first.search,constants.applicationSearchFilter('Fictional'));
  assert.deepEqual(h.calls.queries[1].filters,[]);
});
test('all three status filters return only exact-case matching records', async () => {
  const h = harness({rows:databaseStatuses.map((status,i) => ({...sample,id:`fictional-${i+1}`,status}))});
  for (const status of databaseStatuses) {
    const response = await h.route.GET(request(`?status=${status}`));
    assert.equal(response.status,200);
    const body = await response.json();
    assert.equal(body.count,1);
    assert.deepEqual(body.applications.map(row => row.status),[status]);
    assert.deepEqual(body.counts,{total:3,Pending:1,Accepted:1,Rejected:1});
  }
});
test('all three status updates persist and refreshed counts and filters reflect each change', async () => {
  const h = harness({rows:[sample,{...sample,id:'fictional-2'}]});
  for (const status of ['Accepted','Rejected','Pending']) {
    const response = await h.route.PATCH(patch({id:sample.id,status,email:'changed@example.com'}));
    assert.equal(response.status,200);
    assert.equal((await response.json()).application.status,status);
    assert.equal(h.rows[0].email,sample.email);
    const overview = await (await h.route.GET(request())).json();
    assert.deepEqual(overview.counts,{total:2,Pending:status==='Pending'?2:1,Accepted:status==='Accepted'?1:0,Rejected:status==='Rejected'?1:0});
    for (const filter of databaseStatuses) {
      const filtered = await (await h.route.GET(request(`?status=${filter}`))).json();
      assert.equal(filtered.count,overview.counts[filter]);
      assert.ok(filtered.applications.every(row => row.status === filter));
    }
  }
  assert.deepEqual(h.calls.queries.filter(query => query.patch).map(query => query.patch),[{status:'Accepted'},{status:'Rejected'},{status:'Pending'}]);
});
test('unsupported and lowercase statuses and malformed filters never reach the database', async () => {
  for (const path of ['?page=0','?page=1.5','?status=deleted','?status=pending','?status=accepted','?status=rejected']) {
    const h = harness();
    assert.equal((await h.route.GET(request(path))).status,400);
    assert.equal(h.calls.queries.length,0);
  }
});
test('invalid statuses, identifiers, and malformed JSON are rejected', async () => {
  for (const body of [JSON.stringify({id:sample.id,status:'accepted'}),JSON.stringify({id:sample.id,status:'pending'}),JSON.stringify({id:sample.id,status:'rejected'}),JSON.stringify({id:sample.id,status:'deleted'}),JSON.stringify({id:{},status:'Pending'}),'not json']) {
    const h = harness();
    assert.equal((await h.route.PATCH(request('',{method:'PATCH',body}))).status,400);
    assert.equal(h.calls.queries.length,0);
  }
});
test('zero-row RLS updates are reported as failures, never as saved', async () => {
  const h = harness({zeroUpdated:true});
  assert.equal((await h.route.PATCH(patch({id:sample.id,status:'Rejected'}))).status,404);
});
test('check violations preserve SQLSTATE and safe database message but never failing-row details', async () => {
  const h = harness({databaseError:checkViolation});
  const response = await h.route.PATCH(patch({id:sample.id,status:'Accepted'}));
  assert.equal(response.status,422);
  const body = await response.json();
  assert.equal(body.code,'23514');
  assert.equal(body.databaseMessage,checkViolation.message);
  assert.match(body.error,/Pending, Accepted, or Rejected/);
  assert.doesNotMatch(JSON.stringify(body),/Fictional failing-row/);
});
test('unexpected check-violation messages are not reflected', async () => {
  const h = harness({databaseError:{code:'23514',message:'private database details',details:'private row'}});
  const body = await (await h.route.PATCH(patch({id:sample.id,status:'Accepted'}))).json();
  assert.equal(body.code,'23514');
  assert.doesNotMatch(JSON.stringify(body),/private/);
});
test('database permission failures retain a useful error code without weakening RLS', async () => {
  const h = harness({databaseError:{code:'42501',message:'private database details'}});
  const response = await h.route.PATCH(patch({id:sample.id,status:'Accepted'}));
  assert.equal(response.status,403);
  const body = await response.json();
  assert.equal(body.code,'42501');
  assert.match(body.error,/did not permit/);
  assert.doesNotMatch(JSON.stringify(body),/private database details/);
});
test('database failures do not disclose raw database details', async () => {
  const h = harness({databaseError:{message:'private database details'}});
  const response = await h.route.GET(request());
  assert.equal(response.status,502);
  assert.doesNotMatch(await response.text(),/private database details/);
});
test('browser error feedback includes the safe diagnostic code and message', async () => {
  const browser = loadTs('lib/admin-api.ts',{'./supabase':{supabase:{auth:{getSession:async () => ({data:{session:{access_token:'fictional-token'}},error:null})}}}}, {
    fetch:async () => Response.json({error:'The database rejected the status.',code:'23514',databaseMessage:checkViolation.message},{status:422}),
  });
  await assert.rejects(browser.adminApi({method:'PATCH'}), error => {
    assert.equal(error.code,'23514');
    assert.equal(error.status,422);
    assert.match(error.message,/23514/);
    assert.ok(error.message.includes(checkViolation.message));
    return true;
  });
});
test('unsafe portfolio schemes cannot become clickable links', () => {
  assert.equal(constants.safePortfolioUrl('javascript:alert(1)'),null);
  assert.equal(constants.safePortfolioUrl('https://example.com/portfolio'),'https://example.com/portfolio');
});
test('search quotes filter punctuation and treats wildcard characters literally', () => {
  assert.equal(constants.applicationSearchFilter('test%_'),'full_name.ilike."%test\\%\\_%",email.ilike."%test\\%\\_%"');
  assert.equal(constants.applicationSearchFilter('a",status.eq.rejected'),'full_name.ilike."%a\\",status.eq.rejected%",email.ilike."%a\\",status.eq.rejected%"');
});
