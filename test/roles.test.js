import test from "node:test";
import assert from "node:assert/strict";
import { privileges } from "../lib/roles.js";

test("org conserva acceso sin variable de instalación y no obtiene administración",()=>{
  const session={user:{email:"organizador@example.com"}};
  const env={ADMIN_EMAIL:"administrador@example.com"};
  assert.equal(privileges(session,env).organizer,true);
  assert.equal(privileges(session,env).admin,false);
  assert.equal(privileges(session,{ADMIN_EMAIL:session.user.email}).admin,false);
  assert.equal(privileges(session,{ORGANIZER_EMAIL:"otro@example.com"}).organizer,false);
  assert.equal(privileges(null,env).organizer,false);
  assert.equal(privileges({user:{email:"otro@example.com"}},env).organizer,false);
  assert.equal(privileges({user:{email:env.ADMIN_EMAIL}},env).admin,true);
});
