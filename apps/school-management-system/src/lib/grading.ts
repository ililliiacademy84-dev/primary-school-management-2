export const GRADE_SCALE = [
  { min: 90, grade: 'A+', label: 'Outstanding' },
  { min: 80, grade: 'A', label: 'Excellent' },
  { min: 70, grade: 'B', label: 'Very good' },
  { min: 60, grade: 'C', label: 'Good' },
  { min: 50, grade: 'D', label: 'Satisfactory' },
  { min: 0, grade: 'F', label: 'Needs improvement' },
];
export const gradeFor = (pct: number) => (GRADE_SCALE.find(g => pct >= g.min) ?? GRADE_SCALE[GRADE_SCALE.length - 1]).grade;
export const PASS_MARK = 50;
