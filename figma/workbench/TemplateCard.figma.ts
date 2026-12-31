// url=https://www.figma.com/design/cmC7K3GIlDak8pM8crYITU/H5%E4%BA%92%E5%8A%A8%E6%B8%B8%E6%88%8F?node-id=32-129
// source=apps/h5-player/src/components/ActivityGallery.tsx
// component=ActivityGallery
import figma from 'figma'
const instance = figma.selectedInstance

const state = instance.getEnum('State', {
  Default: 'default',
  Hover: 'hover',
})

const stateNote =
  state === 'hover'
    ? 'Hover state displays the .saas-card-hover-cta action overlay'
    : 'Default resting card state'

export default {
  example: figma.code`
    {/* ${stateNote} */}
    <ActivityGallery
      activities={activities}
      loading={loadingList}
      error={listError}
      onRetry={() => void fetchActivities()}
      onSelectActivity={handleOpenActivity}
    />
  `,
  imports: ['import { ActivityGallery } from "./components/ActivityGallery"'],
  id: 'cf-template-card',
  metadata: {
    nestable: false,
  },
}
