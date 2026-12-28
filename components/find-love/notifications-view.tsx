"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { sendNotificationPreviewAction } from "@/lib/find-love/actions";
import type { NotificationTemplate } from "@/lib/find-love/types";
import { cn } from "@/lib/utils";

export function NotificationsView({
  templates: initialTemplates,
  stats,
}: {
  templates: NotificationTemplate[];
  stats?: { sent: number; deliveryRate: string; reminders: number };
}) {
  const [templates] = useState<NotificationTemplate[]>(initialTemplates);
  const [selectedTemplate, setSelectedTemplate] =
    useState<NotificationTemplate | null>(null);
  const [testSent, setTestSent] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [pending, startTransition] = useTransition();

  const activeCount = templates.filter((t) => t.status === "active").length;

  function handleSendTest() {
    if (!selectedTemplate || pending) return;
    startTransition(async () => {
      const result = await sendNotificationPreviewAction(selectedTemplate.id);
      setFeedback(result.message);
      setTestSent(result.success);
    });
  }

  return (
    <div className="space-y-6">
      {/* Compact 4-Card Summary */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Sent (30d)",
            value: stats ? stats.sent.toLocaleString() : "12,852",
          },
          {
            label: "Delivery rate",
            value: stats ? stats.deliveryRate : "98.4%",
          },
          {
            label: "Active templates",
            value: String(activeCount),
          },
          {
            label: "Scheduled reminders",
            value: stats ? stats.reminders.toLocaleString() : "1,420",
          },
        ].map((item) => (
          <Card key={item.label} className="px-5 py-4">
            <p className="text-[13px] font-medium text-muted-foreground">
              {item.label}
            </p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
              {item.value}
            </p>
          </Card>
        ))}
      </section>

      {/* Templates Table */}
      <Card className="overflow-hidden">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-[15px] font-semibold text-foreground">
            Automated templates
          </h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            System messages for verification results, payments, and membership renewals.
          </p>
        </div>

        {templates.length === 0 ? (
          <EmptyState
            title="No notification templates"
            description="Automated notification templates will appear here."
          />
        ) : (
          <Table className="min-w-0">
            <thead>
              <tr>
                <Th>Template</Th>
                <Th>Trigger</Th>
                <Th>Channels</Th>
                <Th>Status</Th>
                <Th>Delivered</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {templates.map((tpl) => (
                <tr key={tpl.id}>
                  <Td>
                    <p className="text-[14px] font-semibold text-foreground">
                      {tpl.name}
                    </p>
                    <p className="text-[13px] text-muted-foreground">
                      {tpl.audience}
                    </p>
                  </Td>
                  <Td className="text-[13px] text-muted-foreground">
                    {tpl.trigger}
                  </Td>
                  <Td className="text-[13px] text-muted-foreground">
                    {tpl.channels.join(" · ")}
                  </Td>
                  <Td className="whitespace-nowrap">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 text-[13px] font-semibold capitalize",
                        tpl.status === "active"
                          ? "text-success"
                          : "text-muted-foreground",
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          tpl.status === "active"
                            ? "bg-success"
                            : "bg-muted-foreground/60",
                        )}
                        aria-hidden
                      />
                      {tpl.status}
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap text-[13px] font-semibold tabular-nums text-foreground">
                    {tpl.deliveredRate}
                  </Td>
                  <Td className="whitespace-nowrap text-right">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSelectedTemplate(tpl);
                        setTestSent(false);
                        setFeedback("");
                      }}
                    >
                      Preview
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {/* Preview Dialog */}
      <Dialog
        open={Boolean(selectedTemplate)}
        onClose={() => setSelectedTemplate(null)}
        size="xl"
        title={selectedTemplate ? selectedTemplate.name : "Template preview"}
        description={
          selectedTemplate
            ? `${selectedTemplate.trigger} · ${selectedTemplate.audience}`
            : undefined
        }
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={pending}
              onClick={handleSendTest}
            >
              <Send className="h-3.5 w-3.5" aria-hidden />
              Send test preview
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setSelectedTemplate(null)}
            >
              Done
            </Button>
          </div>
        }
      >
        {selectedTemplate ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                Message body
              </span>
              <div className="rounded-xl border border-border bg-surface/60 p-4 font-mono text-[13px] leading-relaxed text-foreground">
                {selectedTemplate.content}
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Variables:{" "}
              <span className="font-mono text-foreground/80">
                {"{amount}"}, {"{due_date}"}, {"{user_name}"}, {"{reason}"},{" "}
                {"{plan_title}"}
              </span>
            </p>

            {feedback ? (
              <div
                role="status"
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium",
                  testSent
                    ? "border-success/25 bg-success-soft text-success"
                    : "border-destructive/25 bg-destructive-soft text-destructive",
                )}
              >
                {testSent ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
                ) : null}
                <span>{feedback}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
