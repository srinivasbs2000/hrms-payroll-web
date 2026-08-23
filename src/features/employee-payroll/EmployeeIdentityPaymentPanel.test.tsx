import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {describe,expect,it,vi} from 'vitest';
import {EmployeeIdentityPaymentPanel} from './EmployeeIdentityPaymentPanel';
import {
  EmployeeIdentityPaymentApi,
  PaymentInstructionWrite,
  validatePaymentInstructionDraft
} from './employee-identity-payment-api';

function permissions(...values:string[]){return new Set(values)}
const identifier={
  identityId:'identifier-identity',payrollRelationshipId:'rel-1',schemeCode:'PAN',identityStatus:'ACTIVE',
  versionId:'identifier-version',versionSequence:1,versionNo:0,maskedValue:'******234F',
  sourceAuthority:'HR_MASTER',sourceReference:'SRC-1',effectiveFrom:'2026-01-01',effectiveTo:null,
  lifecycleStatus:'DRAFT',verificationEvidenceRef:null,verifiedAt:null,verifiedBy:null,approvedAt:null,
  approvedBy:null,approvalEvidenceRef:null,supersedesVersionId:null
};
const bank={
  identityId:'bank-identity',payrollRelationshipId:'rel-1',code:'PRIMARY',identityStatus:'ACTIVE',
  versionId:'bank-version',versionSequence:1,versionNo:0,bankName:'Synthetic Bank',branchName:null,
  routingCode:'SYNTH0001',maskedAccountHolderName:'******** Employee',currencyCode:'INR',
  maskedAccountNumber:'****7890',effectiveFrom:'2026-01-01',effectiveTo:null,lifecycleStatus:'DRAFT',
  verificationEvidenceRef:null,verifiedAt:null,verifiedBy:null,impactReviewedAt:null,impactReviewedBy:null,
  impactReviewEvidenceRef:null,approvedAt:null,approvedBy:null,approvalEvidenceRef:null,suspendedAt:null,
  suspendedBy:null,suspensionReason:null,supersedesVersionId:null
};

function api(overrides:Partial<EmployeeIdentityPaymentApi>={}):EmployeeIdentityPaymentApi{
  return {
    identifiers:vi.fn().mockResolvedValue([identifier]),
    writeIdentifier:vi.fn(),
    verifyIdentifier:vi.fn(),
    approveIdentifier:vi.fn(),
    revealIdentifier:vi.fn().mockResolvedValue({identityId:'identifier-identity',versionId:'identifier-version',kind:'PAYROLL_IDENTIFIER',value:'ABCDE1234F',effectiveFrom:'2026-01-01',effectiveTo:null}),
    mismatches:vi.fn().mockResolvedValue([]),
    createMismatch:vi.fn(),
    resolveMismatch:vi.fn(),
    bankAccounts:vi.fn().mockResolvedValue([bank]),
    writeBankAccount:vi.fn(),
    verifyBank:vi.fn(),
    reviewBankImpact:vi.fn(),
    approveBank:vi.fn(),
    suspendBank:vi.fn(),
    revealBank:vi.fn().mockResolvedValue({identityId:'bank-identity',versionId:'bank-version',kind:'BANK_ACCOUNT',value:'1234567890',effectiveFrom:'2026-01-01',effectiveTo:null}),
    instructions:vi.fn().mockResolvedValue([]),
    writeInstruction:vi.fn(),
    reviewInstructionImpact:vi.fn(),
    approveInstruction:vi.fn(),
    restrictions:vi.fn().mockResolvedValue([]),
    createRestriction:vi.fn(),
    clearRestriction:vi.fn(),
    readiness:vi.fn().mockResolvedValue({payrollRelationshipId:'rel-1',currencyCode:'INR',asOf:'2026-08-22',ready:false,findings:[{severity:'BLOCKER',code:'PAYMENT_INSTRUCTION_MISSING',detail:'Approved instruction is required'}]}),
    ...overrides
  };
}

const readPermissions=[
  'employee-payroll.identifier.read','employee-payroll.identity-mismatch.read',
  'employee-payroll.bank-account.read','employee-payroll.payment-instruction.read',
  'employee-payroll.payment-restriction.read','employee-payroll.payment-readiness.read'
];

describe('EmployeeIdentityPaymentPanel',()=>{
  it('renders only masked sensitive values on ordinary reads',async()=>{
    render(<EmployeeIdentityPaymentPanel relationshipId="rel-1" currencyCode="INR" asOf="2026-08-22" permissions={permissions(...readPermissions)} api={api()}/>);
    expect(await screen.findByText('******234F',{exact:false})).toBeInTheDocument();
    expect(screen.getByText('****7890',{exact:false})).toBeInTheDocument();
    expect(screen.queryByText('ABCDE1234F')).not.toBeInTheDocument();
    expect(screen.queryByText('1234567890')).not.toBeInTheDocument();
  });

  it('requires explicit reveal permission and reason, then lets the operator clear the revealed value',async()=>{
    const mocked=api();
    render(<EmployeeIdentityPaymentPanel relationshipId="rel-1" currencyCode="INR" asOf="2026-08-22"
      permissions={permissions(...readPermissions,'employee-payroll.identifier.reveal')} api={mocked}/>);
    await screen.findByText('******234F',{exact:false});
    const reason=screen.getByLabelText('Reveal reason for PAN');
    fireEvent.change(reason,{target:{value:'support-case-authorized'}});
    fireEvent.click(screen.getByRole('button',{name:'Reveal identifier'}));
    expect(await screen.findByTestId('sensitive-reveal-value')).toHaveTextContent('ABCDE1234F');
    expect(mocked.revealIdentifier).toHaveBeenCalledWith('rel-1','identifier-version','support-case-authorized');
    fireEvent.click(screen.getByRole('button',{name:'Hide sensitive value now'}));
    await waitFor(()=>expect(screen.queryByText('ABCDE1234F')).not.toBeInTheDocument());
  });

  it('does not render write or reveal controls for a read-only caller',async()=>{
    render(<EmployeeIdentityPaymentPanel relationshipId="rel-1" currencyCode="INR" asOf="2026-08-22" permissions={permissions(...readPermissions)} api={api()}/>);
    await screen.findByText('******234F',{exact:false});
    expect(screen.queryByRole('form',{name:'Create payroll identifier'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'Reveal identifier'})).not.toBeInTheDocument();
    expect(screen.queryByRole('form',{name:'Create employee bank account'})).not.toBeInTheDocument();
    expect(screen.getByText(/employee-payroll.identifier.write/)).toBeInTheDocument();
  });

  it('renders mismatch severity and governed resolution instead of implying payroll overwrites HR identity',async()=>{
    const mocked=api({
      mismatches:vi.fn().mockResolvedValue([{
        id:'m1',payrollRelationshipId:'rel-1',versionNo:0,affectedField:'LEGAL_NAME',sourceKind:'HR_MASTER',
        sourceAuthority:'HR_MASTER',sourceReference:'SRC',classification:'IDENTITY_VARIANCE',
        paymentImpact:'BLOCKING',correctionOwner:'HR_MASTER',status:'OPEN',detectedAt:'2026-08-22T00:00:00Z',
        resolvedAt:null,resolvedBy:null
      }])
    });
    render(<EmployeeIdentityPaymentPanel relationshipId="rel-1" currencyCode="INR" asOf="2026-08-22"
      permissions={permissions(...readPermissions,'employee-payroll.identity-mismatch.resolve')} api={mocked}/>);
    expect(await screen.findByText('BLOCKING')).toBeInTheDocument();
    expect(screen.getByText(/authoritative identity corrections stay with the named source owner/i)).toBeInTheDocument();
    expect(screen.getByRole('form',{name:'Resolve mismatch LEGAL_NAME'})).toBeInTheDocument();
  });

  it('renders readiness blocker code and detail from the backend response',async()=>{
    render(<EmployeeIdentityPaymentPanel relationshipId="rel-1" currencyCode="INR" asOf="2026-08-22" permissions={permissions(...readPermissions)} api={api()}/>);
    expect(await screen.findByText('PAYMENT_INSTRUCTION_MISSING')).toBeInTheDocument();
    expect(screen.getByText(/Approved instruction is required/)).toBeInTheDocument();
    expect(screen.getByText('NOT READY')).toBeInTheDocument();
  });
  it('allows first verified bank approval without a successor-only impact review',async()=>{
    const firstVerified={...bank,lifecycleStatus:'VERIFIED',versionNo:1,verifiedAt:'2026-08-23T00:00:00Z',verifiedBy:'payroll.eip.verifier'};
    render(<EmployeeIdentityPaymentPanel relationshipId="rel-1" currencyCode="INR" asOf="2026-08-22"
      permissions={permissions(...readPermissions,'employee-payroll.bank-account.approve','employee-payroll.bank-account.verify')}
      api={api({bankAccounts:vi.fn().mockResolvedValue([firstVerified])})}/>);
    expect(await screen.findByRole('button',{name:'Approve bank account'})).toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'Review bank impact'})).not.toBeInTheDocument();
  });

  it('requires impact review before approval only for bank successors',async()=>{
    const successor={...bank,lifecycleStatus:'VERIFIED',versionNo:1,verifiedAt:'2026-08-23T00:00:00Z',verifiedBy:'payroll.eip.verifier',supersedesVersionId:'prior-bank-version'};
    render(<EmployeeIdentityPaymentPanel relationshipId="rel-1" currencyCode="INR" asOf="2026-08-22"
      permissions={permissions(...readPermissions,'employee-payroll.bank-account.approve','employee-payroll.bank-account.verify')}
      api={api({bankAccounts:vi.fn().mockResolvedValue([successor])})}/>);
    expect(await screen.findByRole('button',{name:'Review bank impact'})).toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'Approve bank account'})).not.toBeInTheDocument();
  });

  it('allows first payment instruction approval without successor impact review',async()=>{
    const initialInstruction={
      identityId:'instruction-identity',payrollRelationshipId:'rel-1',code:'PRIMARY_PAY',
      identityStatus:'PENDING_APPROVAL',versionId:'instruction-version',versionSequence:1,versionNo:0,
      currencyCode:'INR',allocationMode:'PERCENTAGE' as const,effectiveFrom:'2026-01-01',effectiveTo:null,
      lifecycleStatus:'DRAFT',impactReviewedAt:null,impactReviewedBy:null,impactReviewEvidenceRef:null,
      approvedAt:null,approvedBy:null,approvalEvidenceRef:null,supersedesVersionId:null,
      lines:[{id:'line-1',lineSequence:1,employeeBankAccountVersionId:'bank-version',lineType:'PERCENTAGE' as const,percentage:100,fixedAmount:null}]
    };
    render(<EmployeeIdentityPaymentPanel relationshipId="rel-1" currencyCode="INR" asOf="2026-08-22"
      permissions={permissions(...readPermissions,'employee-payroll.payment-instruction.approve')}
      api={api({instructions:vi.fn().mockResolvedValue([initialInstruction])})}/>);
    expect(await screen.findByRole('button',{name:'Approve payment instruction'})).toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'Review instruction impact'})).not.toBeInTheDocument();
  });

});

describe('validatePaymentInstructionDraft',()=>{
  const base:PaymentInstructionWrite={
    code:'PRIMARY_PAY',currencyCode:'INR',allocationMode:'PERCENTAGE',
    effectiveFrom:'2026-01-01',
    lines:[{lineSequence:1,employeeBankAccountVersionId:'bank-1',lineType:'PERCENTAGE',percentage:100}]
  };

  it('accepts exact 100 percent allocation',()=>{
    expect(validatePaymentInstructionDraft(base)).toEqual([]);
  });

  it('rejects percentage allocation that does not total 100',()=>{
    expect(validatePaymentInstructionDraft({...base,lines:[{...base.lines[0],percentage:75}]}))
      .toContain('Percentage allocation must total exactly 100%.');
  });

  it('accepts fixed lines with exactly one remainder line',()=>{
    expect(validatePaymentInstructionDraft({
      ...base,allocationMode:'FIXED_THEN_REMAINDER',
      lines:[
        {lineSequence:1,employeeBankAccountVersionId:'bank-1',lineType:'FIXED_AMOUNT',fixedAmount:1000},
        {lineSequence:2,employeeBankAccountVersionId:'bank-2',lineType:'REMAINING_BALANCE'}
      ]
    })).toEqual([]);
  });

  it('rejects mixed percentage lines in fixed-then-remainder mode',()=>{
    const errors=validatePaymentInstructionDraft({
      ...base,allocationMode:'FIXED_THEN_REMAINDER',
      lines:[
        {lineSequence:1,employeeBankAccountVersionId:'bank-1',lineType:'FIXED_AMOUNT',fixedAmount:1000},
        {lineSequence:2,employeeBankAccountVersionId:'bank-2',lineType:'PERCENTAGE',percentage:10}
      ]
    });
    expect(errors.some(item=>item.includes('exactly one remaining-balance line'))).toBe(true);
  });
});
