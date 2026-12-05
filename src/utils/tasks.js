export function buildStarterPersonalTasks(steps = []) {
  return steps.map((step, idx) => ({
    id: `task-${idx + 1}`,
    title: step.title,
    description: step.description || null,
    dueDate: null,
    dueTime: null,
    reminderMinutesBefore: 60,
    completed: false,
  }));
}
