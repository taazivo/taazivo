export const taskStatuses = { pending: "Pending", in_progress: "In progress", completed: "Completed" } as const;

export type TeamTask = {
  id: string;
  title: string;
  assignee_name: string;
  due_at: string;
  priority: "normal" | "high";
  status: keyof typeof taskStatuses;
  version: number;
};
