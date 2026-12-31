// url=https://www.figma.com/design/cmC7K3GIlDak8pM8crYITU/H5%E4%BA%92%E5%8A%A8%E6%B8%B8%E6%88%8F?node-id=202-439
// source=packages/shell/src/components/LeadCaptureForm.tsx
// component=LeadCaptureForm
import figma from 'figma'
const instance = figma.selectedInstance

const state = instance.getEnum('State', {
  Default: 'default',
  ValidationError: 'validation_error',
  Submitting: 'submitting',
})

const stateNote =
  state === 'validation_error'
    ? 'Validation error state highlighting missing or invalid contact fields'
    : state === 'submitting'
      ? 'Submitting state with disabled submit button while awaiting API response'
      : 'Default lead capture state awaiting participant contact details'

export default {
  example: figma.code`
    {/* ${stateNote} */}
    <LeadCaptureForm
      recordId={record.recordId}
      prizeName={record.prizeName}
      requiredFields={record.requiredFields}
      onSubmitLead={submitLead}
      onSuccess={onLeadSubmitted}
      onCancel={resetToReady}
    />
  `,
  imports: ['import { LeadCaptureForm } from "@h5-games/shell"'],
  id: 'h5-lead-capture-form',
  metadata: {
    nestable: true,
  },
}
