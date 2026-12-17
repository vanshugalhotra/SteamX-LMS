import type {
  StudentAssignmentGrades,
  StudentAssignmentGradeRecord,
  StudentAssignmentSummary,
  StudentAssignmentSubmissionState,
  StudentLearningOutline,
} from './types';

export interface StudentGradeRow {
  id: string;
  title: string;
  moduleId: string | null;
  submissionState: StudentAssignmentSubmissionState;
  grade: StudentAssignmentGradeRecord['grade'] | null;
}

export interface StudentGradeModuleGroup {
  id: string;
  title: string;
  position: number | null;
  rows: StudentGradeRow[];
}

export function makeStudentGradeRows(
  assignments: StudentAssignmentSummary[],
  history: StudentAssignmentGrades,
): StudentGradeRow[] {
  const gradesById = new Map(history.items.map((item) => [item.assignmentId, item]));
  const includedGradeIds = new Set<string>();
  const rows = assignments.map((assignment) => {
    const gradeRecord = gradesById.get(assignment.id);
    if (gradeRecord) includedGradeIds.add(assignment.id);
    return {
      id: assignment.id,
      title: assignment.title,
      moduleId: assignment.moduleId ?? gradeRecord?.moduleId ?? null,
      submissionState: assignment.submissionState,
      grade: gradeRecord?.grade ?? null,
    };
  });

  for (const gradeRecord of history.items) {
    if (includedGradeIds.has(gradeRecord.assignmentId)) continue;
    rows.push({
      id: gradeRecord.assignmentId,
      title: gradeRecord.title,
      moduleId: gradeRecord.moduleId,
      submissionState: 'GRADED',
      grade: gradeRecord.grade,
    });
  }
  return rows;
}

export function groupStudentGradeRows(
  rows: StudentGradeRow[],
  outline: StudentLearningOutline,
): StudentGradeModuleGroup[] {
  const modulePositions = new Map(outline.modules.map((module) => [module.id, module.position]));
  const moduleTitles = new Map(outline.modules.map((module) => [module.id, module.title]));
  const groups = new Map<string, StudentGradeModuleGroup>();

  for (const row of rows) {
    const id = row.moduleId ?? 'module-unspecified';
    const knownTitle = row.moduleId ? moduleTitles.get(row.moduleId) : undefined;
    const group = groups.get(id) ?? {
      id,
      title: knownTitle ?? 'Module information unavailable',
      position: row.moduleId ? (modulePositions.get(row.moduleId) ?? null) : null,
      rows: [],
    };
    group.rows.push(row);
    groups.set(id, group);
  }

  return [...groups.values()].sort((first, second) => {
    if (first.position === null) return second.position === null ? 0 : 1;
    if (second.position === null) return -1;
    return first.position - second.position;
  });
}

export function formatGradePercent(value: number) {
  return `${value.toFixed(2)}%`;
}

export function getStudentInitials(name: string | undefined) {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  return (
    parts
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || 'S'
  );
}
