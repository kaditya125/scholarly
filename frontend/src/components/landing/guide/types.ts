import type { MascotTouchHandlers } from '../../dashboard/StudentMascotStage';

export type { StudentMascotHandle } from '../../dashboard/StudentMascotStage';
export type TouchZoneHandler = NonNullable<MascotTouchHandlers['onTouch']>;
