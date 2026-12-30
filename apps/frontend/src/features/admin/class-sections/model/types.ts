export interface ClassSection {
  id: string;
  schoolId: string;
  className: string;
  sectionName: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateClassSectionPayload {
  schoolId: string;
  className: string;
  sectionName?: string;
}

export interface UpdateClassSectionPayload {
  className?: string;
  sectionName?: string;
}

export const classSectionLabel = (c: Pick<ClassSection, 'className' | 'sectionName'>) =>
  `${c.className} - ${c.sectionName}`;

/** The backend names the section "All" when a class is not split into sections. */
export const isWholeClass = (sectionName: string) => sectionName.trim().toLowerCase() === 'all';

/** For the avatar: "Grade 8 - A" is "8A", "Grade 10 - All" is "10", "Nursery - B" is "NB". */
export function classSectionInitials({
  className,
  sectionName,
}: Pick<ClassSection, 'className' | 'sectionName'>) {
  const grade = /\d{1,2}/.exec(className)?.[0] ?? className.trim().charAt(0);
  const section = isWholeClass(sectionName) ? '' : sectionName.trim().charAt(0);
  return `${grade}${section}`.toUpperCase();
}
