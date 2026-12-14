export const taskStatuses = { pending: "Pending", in_progress: "In progress", completed: "Completed" } as const;

export const taskModules = ["general","catalog","pricing","orders","procurement","inventory","packing","dispatch","delivery","support","payments"] as const;

export type TeamTask = {
  id: string;
  title: string;
  assignee_id: string;
  description: string;
  business_module: typeof taskModules[number];
  internal_notes: string;
  assignee_name: string;
  due_at: string;
  priority: "normal" | "high";
  status: keyof typeof taskStatuses;
  version: number;
};
