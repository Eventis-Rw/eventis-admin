"use client";

import { useState } from "react";
import Link from "next/link";
import { BarChart2, ListChecks, PhoneCall } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import type { AdminChatExtrasPayload } from "@/lib/eventis/platform-data";
import { fmtDateTime, fmtNumber } from "@/lib/format";

export function ChatExtrasPanel({ extras }: { extras: AdminChatExtrasPayload }) {
  const [tab, setTab] = useState<"calls" | "polls" | "lists">("calls");

  return (
    <Card>
      <CardHeader
        title="Group Calls, Polls & Contribution Lists"
        description="Monitor voice/video calls, group polls, and Ikibina/contribution lists created on mobile."
        action={
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant={tab === "calls" ? "primary" : "secondary"} onClick={() => setTab("calls")}>
              <PhoneCall className="h-3.5 w-3.5" /> Calls ({extras.calls.length})
            </Button>
            <Button size="sm" variant={tab === "polls" ? "primary" : "secondary"} onClick={() => setTab("polls")}>
              <BarChart2 className="h-3.5 w-3.5" /> Polls ({extras.polls.length})
            </Button>
            <Button size="sm" variant={tab === "lists" ? "primary" : "secondary"} onClick={() => setTab("lists")}>
              <ListChecks className="h-3.5 w-3.5" /> Lists ({extras.lists.length})
            </Button>
          </div>
        }
      />

      {tab === "calls" ? (
        extras.calls.length === 0 ? (
          <EmptyState title="No recent calls" description="Direct and group voice/video calls appear here." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Conversation</Th>
                <Th>Caller</Th>
                <Th>Type</Th>
                <Th>Status</Th>
                <Th>Started</Th>
                <Th>Ended</Th>
              </tr>
            </thead>
            <tbody>
              {extras.calls.map((call) => (
                <tr key={call.id}>
                  <Td>
                    <Link href={`/eventis/chat/${call.conversationId}`} className="font-medium text-primary hover:underline">
                      {call.conversationTitle}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{call.conversationType}</span>
                  </Td>
                  <Td>
                    <Link href={`/eventis/users/${call.callerId}`} className="hover:underline">
                      {call.callerName}
                    </Link>
                  </Td>
                  <Td><Badge tone="info">{call.type}</Badge></Td>
                  <Td>
                    <Badge tone={call.status === "ACCEPTED" ? "success" : call.status === "MISSED" || call.status === "REJECTED" ? "danger" : "neutral"}>
                      {call.status}
                    </Badge>
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">{fmtDateTime(call.startedAt)}</Td>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">
                    {call.endedAt ? fmtDateTime(call.endedAt) : "—"}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )
      ) : null}

      {tab === "polls" ? (
        extras.polls.length === 0 ? (
          <EmptyState title="No group polls yet" description="Polls created inside groups appear here." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Question</Th>
                <Th>Group</Th>
                <Th>Options</Th>
                <Th className="text-right">Votes</Th>
                <Th>Created</Th>
              </tr>
            </thead>
            <tbody>
              {extras.polls.map((poll) => (
                <tr key={poll.id}>
                  <Td className="max-w-[240px] font-medium">
                    <span className="block truncate">{poll.question}</span>
                    <span className="block text-xs text-muted-foreground">by {poll.creatorName}</span>
                  </Td>
                  <Td>
                    <Link href={`/eventis/chat/${poll.conversationId}`} className="text-primary hover:underline">
                      {poll.conversationTitle}
                    </Link>
                  </Td>
                  <Td className="max-w-[260px] truncate text-xs text-muted-foreground">
                    {poll.options.map((o) => `${o.text} (${o.votes})`).join(" · ")}
                  </Td>
                  <Td className="text-right tabular-nums">{fmtNumber(poll.totalVotes)}</Td>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">{fmtDateTime(poll.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )
      ) : null}

      {tab === "lists" ? (
        extras.lists.length === 0 ? (
          <EmptyState title="No group lists yet" description="Ikibina, contribution, and attendance lists appear here." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>List</Th>
                <Th>Group</Th>
                <Th className="text-right">Paid / Entries</Th>
                <Th className="text-right">Collected</Th>
                <Th>Created</Th>
              </tr>
            </thead>
            <tbody>
              {extras.lists.map((list) => (
                <tr key={list.id}>
                  <Td className="font-medium">
                    <span className="block">{list.title}</span>
                    <span className="block text-xs text-muted-foreground">by {list.creatorName}</span>
                  </Td>
                  <Td>
                    <Link href={`/eventis/chat/${list.conversationId}`} className="text-primary hover:underline">
                      {list.conversationTitle}
                    </Link>
                  </Td>
                  <Td className="text-right tabular-nums">
                    {list.paidEntries} / {list.totalEntries}
                  </Td>
                  <Td className="whitespace-nowrap text-right tabular-nums">
                    {fmtNumber(list.totalCollected)} {list.currency}
                    {list.targetAmount ? ` / ${fmtNumber(list.targetAmount)}` : ""}
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted-foreground">{fmtDateTime(list.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )
      ) : null}
    </Card>
  );
}
