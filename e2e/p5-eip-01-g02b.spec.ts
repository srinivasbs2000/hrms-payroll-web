import {expect,Page,test} from '@playwright/test';
import {e2ePassword,expectNoStoredTokens} from './support/auth';
import {guardApi,waitForApi} from './support/network';

let sequence=0;
function token(){sequence+=1;return `${Date.now().toString().slice(-7)}${String(sequence).padStart(2,'0')}`}
function uiOrigin(){return `http://localhost:${process.env.P5_EIP_UI_PORT?.trim()||'5173'}`}
function keycloakPort(){return process.env.P5_EIP_KEYCLOAK_PORT?.trim()||'8081'}
function e2eAsOf(){
  const value=process.env.P5_EIP_AS_OF?.trim();
  if(!value||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)){
    throw new Error('P5_EIP_AS_OF must be an ISO date');
  }
  return value;
}
function shiftIsoDate(value:string,days:number){
  const date=new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString().slice(0,10);
}
function actorPassword(){
  const value=process.env.P5_EIP_ACTOR_PASSWORD?.trim();
  if(!value)throw new Error('P5_EIP_ACTOR_PASSWORD is required for isolated SoD E2E');
  return value;
}

async function loginRuntime(page:Page,username:string,password:string){
  await page.goto(`${uiOrigin()}/`);
  await expect(page.getByRole('button',{name:'Sign in with Keycloak'})).toBeVisible();
  await page.getByRole('button',{name:'Sign in with Keycloak'}).click();
  await expect(page).toHaveURL(new RegExp(`localhost:${keycloakPort()}/realms/payroll`));
  await page.locator('#username').fill(username);
  await page.locator('#password').fill(password);
  await page.locator('#kc-login').click();

  if(page.url().includes('execution=VERIFY_PROFILE')){
    await expect(page.getByRole('heading',{name:'Update Account Information'})).toBeVisible();
    await page.locator('#email').fill(`${username.replaceAll('.','-')}@example.invalid`);
    await page.locator('#firstName').fill('Payroll');
    await page.locator('#lastName').fill('EIP Actor');
    await page.locator('#kc-update-profile-form input[type="submit"]').click();
  }

  await expect(page).toHaveURL(new RegExp(`^${uiOrigin().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}/`));
  await expect(page.getByText(username,{exact:true})).toBeVisible();
  await expect(page.getByText('Tenant 00000000-0000-0000-0000-000000000001')).toBeVisible();
}

async function openFixtureRelationship(page:Page){
  await page.goto(`${uiOrigin()}/employee-payroll`);
  await expect(page.getByRole('heading',{name:'Employee payroll',exact:true})).toBeVisible();

  const asOf=e2eAsOf();
  const effectiveDate=page.getByLabel('Employee payroll effective date');
  await expect(effectiveDate).toHaveValue(/\d{4}-\d{2}-\d{2}/);

  if(await effectiveDate.inputValue()===asOf){
    const alternateAsOf=shiftIsoDate(asOf,-1);
    const alternateResponse=await waitForApi(
      page,'GET',`/api/v1/payroll-relationships?asOf=${alternateAsOf}`,
      ()=>effectiveDate.fill(alternateAsOf));
    expect(alternateResponse.status()).toBe(200);
  }

  const relationshipsResponse=await waitForApi(
    page,'GET',`/api/v1/payroll-relationships?asOf=${asOf}`,
    ()=>effectiveDate.fill(asOf));
  expect(relationshipsResponse.status()).toBe(200);
  const rows=await relationshipsResponse.json() as Array<{employeeNumber?:string}>;
  expect(rows.some(row=>row.employeeNumber==='E2E-EMP-001')).toBe(true);

  const employee=page.getByRole('button',{name:/E2E-EMP-001/}).first();
  await expect(employee).toBeVisible();
  await employee.click();
  await expect(page.getByRole('heading',{name:'Identity, bank & payment readiness'})).toBeVisible();
}

test.describe('P5-EIP-01 G02B identity, bank and payment readiness UI',()=>{
  test('maker verifier approver complete governed payment-readiness journey against the real backend',async({page,browser})=>{
    const makerNetwork=guardApi(page);
    await loginRuntime(page,'payroll.admin',e2ePassword('E2E_PAYROLL_ADMIN_PASSWORD'));
    await openFixtureRelationship(page);

    const suffix=token();
    const identifierForm=page.getByRole('form',{name:'Create payroll identifier'});
    await identifierForm.getByLabel('Identifier scheme').fill('PAN');
    await identifierForm.getByLabel('Identifier value').fill(`SYNTH${suffix.slice(-6)}X`);
    await identifierForm.getByLabel('Source reference').fill(`EIP-${suffix}`);
    await identifierForm.getByLabel('Effective from').fill('2026-01-01');
    const identifierResponse=await waitForApi(
      page,'POST','/identifiers',
      ()=>identifierForm.getByRole('button',{name:'Create identifier version'}).click());
    expect(identifierResponse.status()).toBe(201);
    const identifier=await identifierResponse.json() as {versionId:string;maskedValue:string};
    expect(identifier.maskedValue).toContain('*');
    await expect(page.getByText(identifier.maskedValue,{exact:false}).first()).toBeVisible();

    const mismatchForm=page.getByRole('form',{name:'Create identity mismatch'});
    await mismatchForm.getByLabel('Affected field').fill('LEGAL_NAME');
    await mismatchForm.getByLabel('Source kind').fill('BANK');
    await mismatchForm.getByLabel('Source authority').fill('SYNTH_BANK');
    await mismatchForm.getByLabel('Source reference').fill(`MISMATCH-${suffix}`);
    await mismatchForm.getByLabel('Authoritative value').fill('SYNTHETIC EMPLOYEE');
    await mismatchForm.getByLabel('Observed value').fill('SYNTHETIC EMPLOYEEE');
    await mismatchForm.getByLabel('Classification').fill('IDENTITY_VARIANCE');
    await mismatchForm.getByLabel('Payment impact').selectOption('WARNING');
    await mismatchForm.getByLabel('Correction owner').fill('HR_MASTER');
    const mismatchResponse=await waitForApi(
      page,'POST','/identity-mismatches',
      ()=>mismatchForm.getByRole('button',{name:'Record identity mismatch'}).click());
    expect(mismatchResponse.status()).toBe(201);

    const bankForm=page.getByRole('form',{name:'Create employee bank account'});
    await bankForm.getByLabel('Bank account code').fill(`PRI_${suffix.slice(-3)}`);
    await bankForm.getByLabel('Bank name').fill('Synthetic Bank');
    await bankForm.getByLabel('Routing code').fill('SYNTH0001');
    await bankForm.getByLabel('Account holder name').fill('Synthetic Employee');
    await bankForm.getByLabel('Currency').fill('INR');
    await bankForm.getByLabel('Account number').fill(`SYNTHACC${suffix.slice(-6)}`);
    await bankForm.getByLabel('Effective from').fill('2026-01-01');
    const bankResponse=await waitForApi(
      page,'POST','/bank-accounts',
      ()=>bankForm.getByRole('button',{name:'Create bank-account version'}).click());
    expect(bankResponse.status()).toBe(201);
    const bank=await bankResponse.json() as {versionId:string;maskedAccountNumber:string};
    expect(bank.maskedAccountNumber).toContain('*');
    await expect(page.getByText(bank.maskedAccountNumber,{exact:false}).first()).toBeVisible();

    const verifierContext=await browser.newContext();
    const verifierPage=await verifierContext.newPage();
    const verifierNetwork=guardApi(verifierPage);
    await loginRuntime(verifierPage,'payroll.eip.verifier',actorPassword());
    await openFixtureRelationship(verifierPage);

    let identifierCard=verifierPage.locator('article.configuration-item').filter({hasText:identifier.maskedValue}).first();
    await identifierCard.getByLabel(/Verification evidence/).fill(`ID-VERIFY-${suffix}`);
    const verifiedIdentifier=await waitForApi(
      verifierPage,'POST',`/identifiers/${identifier.versionId}/verify`,
      ()=>identifierCard.getByRole('button',{name:'Verify identifier'}).click());
    expect(verifiedIdentifier.status()).toBe(200);

    let bankCard=verifierPage.locator('article.configuration-item').filter({hasText:bank.maskedAccountNumber}).first();
    await bankCard.getByLabel('Bank verification evidence').fill(`BANK-VERIFY-${suffix}`);
    const verifiedBank=await waitForApi(
      verifierPage,'POST',`/bank-accounts/${bank.versionId}/verify`,
      ()=>bankCard.getByRole('button',{name:'Verify bank account'}).click());
    expect(verifiedBank.status()).toBe(200);
    await expectNoStoredTokens(verifierPage);
    verifierNetwork.assertClean();
    await verifierContext.close();

    const approverContext=await browser.newContext();
    const approverPage=await approverContext.newPage();
    const approverNetwork=guardApi(approverPage);
    await loginRuntime(approverPage,'payroll.eip.approver',actorPassword());
    await openFixtureRelationship(approverPage);

    identifierCard=approverPage.locator('article.configuration-item').filter({hasText:identifier.maskedValue}).first();
    await identifierCard.getByLabel(/Approval evidence/).fill(`ID-APPROVE-${suffix}`);
    const approvedIdentifier=await waitForApi(
      approverPage,'POST',`/identifiers/${identifier.versionId}/approve`,
      ()=>identifierCard.getByRole('button',{name:'Approve identifier'}).click());
    expect(approvedIdentifier.status()).toBe(200);

    bankCard=approverPage.locator('article.configuration-item').filter({hasText:bank.maskedAccountNumber}).first();
    await bankCard.getByLabel('Bank approval evidence').fill(`BANK-APPROVE-${suffix}`);
    const approvedBank=await waitForApi(
      approverPage,'POST',`/bank-accounts/${bank.versionId}/approve`,
      ()=>bankCard.getByRole('button',{name:'Approve bank account'}).click());
    expect(approvedBank.status()).toBe(200);

    const mismatchCard=approverPage.locator('article.configuration-item').filter({hasText:'LEGAL_NAME'}).first();
    const mismatchResolution=mismatchCard.getByRole('form',{name:'Resolve mismatch LEGAL_NAME'});
    await mismatchResolution.locator('select').selectOption('CORRECTED_AT_SOURCE');
    await mismatchResolution.getByRole('textbox',{name:'Resolution reason',exact:true})
      .fill('Corrected at authoritative source');
    await mismatchResolution.getByRole('textbox',{name:'Resolution evidence',exact:true})
      .fill(`MISMATCH-RESOLVE-${suffix}`);
    const resolvedMismatch=await waitForApi(
      approverPage,'POST','/identity-mismatches/',
      ()=>mismatchResolution.getByRole('button',{name:'Resolve mismatch'}).click());
    expect(resolvedMismatch.status()).toBe(200);

    await page.getByRole('button',{name:'Refresh readiness data'}).click();
    const instructionForm=page.getByRole('form',{name:'Create payment instruction'});
    await instructionForm.getByLabel('Instruction code').fill(`PAY_${suffix.slice(-4)}`);
    await instructionForm.getByLabel('Allocation mode').selectOption('PERCENTAGE');
    await instructionForm.getByLabel('Payment currency').fill('INR');
    await instructionForm.getByLabel('Instruction effective from').fill('2026-01-01');
    await instructionForm.getByLabel('Allocation line 1 bank').selectOption({index:1});
    const instructionResponse=await waitForApi(
      page,'POST','/payment-instructions',
      ()=>instructionForm.getByRole('button',{name:'Create payment instruction'}).click());
    expect(instructionResponse.status()).toBe(201);
    const instruction=await instructionResponse.json() as {versionId:string;code:string};

    await approverPage.getByRole('button',{name:'Refresh readiness data'}).click();
    const instructionCard=approverPage.locator('article.configuration-item').filter({hasText:instruction.code}).first();
    await instructionCard.getByLabel('Instruction approval evidence').fill(`INSTRUCTION-APPROVE-${suffix}`);
    const approvedInstruction=await waitForApi(
      approverPage,'POST',`/payment-instructions/${instruction.versionId}/approve`,
      ()=>instructionCard.getByRole('button',{name:'Approve payment instruction'}).click());
    expect(approvedInstruction.status()).toBe(200);

    await page.getByRole('button',{name:'Refresh readiness data'}).click();
    const restrictionForm=page.getByRole('form',{name:'Create payment restriction'});
    await restrictionForm.getByLabel('Restriction kind').selectOption('SECURITY');
    await restrictionForm.getByLabel('Source reference').fill(`SEC-${suffix}`);
    await restrictionForm.getByLabel('Reason code').fill('SECURITY_REVIEW');
    await restrictionForm.getByLabel('Evidence reference').fill(`SEC-EVIDENCE-${suffix}`);
    await restrictionForm.getByLabel('Effective from').fill(e2eAsOf());
    const restrictionResponse=await waitForApi(
      page,'POST','/payment-restrictions',
      ()=>restrictionForm.getByRole('button',{name:'Create payment restriction'}).click());
    expect(restrictionResponse.status()).toBe(201);
    const restriction=await restrictionResponse.json() as {id:string};

    const blockedResponse=await waitForApi(
      page,'GET','/payment-readiness',
      ()=>page.getByRole('button',{name:'Re-evaluate readiness'}).click());
    expect(blockedResponse.status()).toBe(200);
    const blocked=await blockedResponse.json() as {
      ready:boolean;
      findings:Array<{severity:string;code:string;detail:string}>;
    };
    const securityFinding=blocked.findings.find(
      finding=>finding.code==='PAYMENT_RESTRICTION_SECURITY');
    expect(securityFinding?.severity).toBe('BLOCKER');
    expect(blocked.ready).toBe(false);
    await expect(page.getByText('PAYMENT_RESTRICTION_SECURITY')).toBeVisible();

    await approverPage.getByRole('button',{name:'Refresh readiness data'}).click();
    const restrictionCard=approverPage.locator('article.configuration-item').filter({hasText:'SECURITY_REVIEW'}).first();
    await restrictionCard.getByLabel('Clearance evidence').fill(`SEC-CLEAR-${suffix}`);
    const cleared=await waitForApi(
      approverPage,'POST',`/payment-restrictions/${restriction.id}/clear`,
      ()=>restrictionCard.getByRole('button',{name:'Clear payment restriction'}).click());
    expect(cleared.status()).toBe(200);

    await page.getByRole('button',{name:'Refresh readiness data'}).click();
    const refreshed=await waitForApi(
      page,'GET','/payment-readiness',
      ()=>page.getByRole('button',{name:'Re-evaluate readiness'}).click());
    expect(refreshed.status()).toBe(200);
    const refreshedReadiness=await refreshed.json() as {
      ready:boolean;
      findings:Array<{severity:string;code:string;detail:string}>;
    };
    expect(refreshedReadiness.findings.some(
      finding=>finding.code==='PAYMENT_RESTRICTION_SECURITY')).toBe(false);
    expect(refreshedReadiness.ready).toBe(true);

    await expectNoStoredTokens(page);
    await expectNoStoredTokens(approverPage);
    makerNetwork.assertClean();
    approverNetwork.assertClean();
    await approverContext.close();
  });
});
