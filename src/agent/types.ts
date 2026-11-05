import type { Exercise, Routine, Session, RoutineExercise } from '../types'
export interface AgentFact { id: string; type: 'summary'|'trend'|'routine'|'recovery'|'adherence'|'empty'; label: string; detail: string; value?: number; unit?: string; points?: {label: string; value: number; sessionId?: number}[]; routineId?: number; exerciseId?: number; sourceSessionIds: number[] }
/** 신체 정보(사용자가 적어 둔 것만). 하나도 없으면 컨텍스트에서 빠진다. */
export interface AgentBody { profile?: { goal?: string; sex?: string; heightCm?: number; bodyWeightKg?: number; skeletalMuscleKg?: number; ageYears?: number }; metrics?: { date: string; weightKg?: number; skeletalMuscleKg?: number; bodyFatPct?: number }[] }
export interface AgentContext { date: string; facts: AgentFact[]; catalog: Exercise[]; routines: Routine[]; sessions: Session[]; consultation: string[]; body?: AgentBody }
export type AgentCardType = 'today'|'trend'|'recovery'|'adherence'|'insight'|'question'
export interface AgentCard { id: string; type: AgentCardType; title: string; text: string; factIds: string[]; routineId?: number; exerciseId?: number; choices?: string[] }
export interface AgentView { kind: 'view'; headline: string; cards: AgentCard[] }
export interface AgentAction { kind: 'action'; operation: 'create'|'update'|'delete'; routineId?: number; name?: string; exercises?: RoutineExercise[] }
export type AgentReply = AgentView | AgentAction | {kind:'message';text:string} | {kind:'question';text:string;choices:string[]}
export interface AgentPreview { id:string; action:AgentAction; title:string; before?:Routine; after?:Routine; expiresAt:number }
