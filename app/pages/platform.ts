import { inject, type Ref } from 'vue'

export type RoomPlatform = {
  transport?: (body: object, signal?: AbortSignal) => Promise<Response>
  text: (value: unknown) => string
  english?: Ref<boolean>
}
const local: RoomPlatform = {
  text: (value) => (value == null ? '' : String(value)),
}

export const usePlatform = () => inject<RoomPlatform>('rehearsal-platform', local)
