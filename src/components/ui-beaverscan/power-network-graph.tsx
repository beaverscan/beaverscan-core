"use client";

/**
 * PowerNetworkGraph — D3 force-directed graph of power networks.
 *
 * Each PowerNetwork is rendered as a "blob" (cluster) of nodes.
 * Nodes are coloured by kind:
 *   producer-constant → var(--color-primary)   (wood/castor brown)
 *   producer-variable → var(--color-secondary) (water blue)
 *   consumer          → var(--color-warning)    (orange)
 *
 * Approach: D3 force simulation with charge + link forces.
 * Networks are clustered using an additional centering force per cluster.
 * No edges rendered between clusters (within-network adjacency not exposed).
 * This is a v1 "blob" render — sufficient per week 7-8 spec.
 *
 * Accessibility:
 *   - role="img" on SVG wrapper.
 *   - sr-only table below listing all networks with node count and deficit.
 *   - Tooltips: HTML overlay on mousemove (fine pointer only).
 *
 * ResizeObserver: used client-side to update width/height dynamically.
 * jsdom mock provides a stub (provided by qa-engineer test harness).
 */

import React, { useRef, useEffect, useCallback, useState } from "react";
import * as d3 from "d3";
import type { PowerNetwork, PowerNetworkNode, PowerNodeKind } from "@/lib/timberborn/analysis/power";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SimNode extends d3.SimulationNodeDatum {
  id: string;
  kind: PowerNodeKind;
  templateName: string;
  output: number;
  input: number;
  networkId: string;
  networkIndex: number;
  /** Cluster centre — updated each tick */
  clusterX: number;
  clusterY: number;
}

interface TooltipState {
  x: number;
  y: number;
  node: SimNode;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const NODE_RADIUS = 6;
const CLUSTER_PADDING = 48;
const HEIGHT = 320;

// ---------------------------------------------------------------------------
// Helper: colour by kind (CSS var read at paint time)
// ---------------------------------------------------------------------------

function cssVar(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v.length > 0 ? v : fallback;
}

function colorForKind(kind: PowerNodeKind): string {
  switch (kind) {
    case "producer-constant":
      return cssVar("--color-primary", "#7A4A1F");
    case "producer-variable":
      return cssVar("--color-secondary", "#1F6F8B");
    case "consumer":
      return cssVar("--color-warning", "#C2701C");
  }
}

// ---------------------------------------------------------------------------
// Build simulation nodes + cluster centres
// ---------------------------------------------------------------------------

function buildSimNodes(
  networks: PowerNetwork[],
  width: number,
  height: number
): SimNode[] {
  const cols = Math.ceil(Math.sqrt(networks.length));
  const colWidth = width / cols;
  const rowHeight = height / Math.ceil(networks.length / cols);

  const nodes: SimNode[] = [];

  networks.forEach((net, netIdx) => {
    const col = netIdx % cols;
    const row = Math.floor(netIdx / cols);
    const cx = colWidth * col + colWidth / 2;
    const cy = rowHeight * row + rowHeight / 2;

    net.nodes.forEach((n: PowerNetworkNode) => {
      nodes.push({
        id: n.entityId,
        kind: n.kind,
        templateName: n.templateName,
        output: n.output,
        input: n.input,
        networkId: net.id,
        networkIndex: netIdx,
        clusterX: cx,
        clusterY: cy,
        x: cx + (Math.random() - 0.5) * 40,
        y: cy + (Math.random() - 0.5) * 40,
      });
    });
  });

  return nodes;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface PowerNetworkGraphProps {
  networks: PowerNetwork[];
  kindLabels: Record<PowerNodeKind, string>;
  ariaSummaryLabel: string;
}

export function PowerNetworkGraph({
  networks,
  kindLabels,
  ariaSummaryLabel,
}: PowerNetworkGraphProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(600);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  // Pointer fine detection (for tooltip on desktop/mouse only)
  const isPointerFine =
    typeof window !== "undefined"
      ? window.matchMedia("(pointer: fine)").matches
      : false;

  const prefersReducedMotion =
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : true;

  // ResizeObserver — update width when container resizes
  useEffect(() => {
    const el = containerRef.current;
    if (el === null) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry !== undefined) {
        setWidth(entry.contentRect.width || 600);
      }
    });

    observer.observe(el);
    // Set initial width
    setWidth(el.clientWidth || 600);

    return () => observer.disconnect();
  }, []);

  const draw = useCallback(() => {
    if (svgRef.current === null || networks.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const simNodes = buildSimNodes(networks, width, HEIGHT);

    // Cluster force: pulls each node toward its cluster centre
    function clusterForce(alpha: number) {
      for (const node of simNodes) {
        const dx = node.clusterX - (node.x ?? 0);
        const dy = node.clusterY - (node.y ?? 0);
        node.vx = (node.vx ?? 0) + dx * alpha * 0.4;
        node.vy = (node.vy ?? 0) + dy * alpha * 0.4;
      }
    }

    // Custom cluster force — wraps the closure as a plain function compatible with D3's Force type
    // reason: D3's Force<N,L> interface requires a callable signature; we cast via unknown to satisfy it
    const clusterForceTyped = clusterForce as unknown as d3.Force<SimNode, undefined>;

    const simulation = d3
      .forceSimulation(simNodes)
      .force("charge", d3.forceManyBody<SimNode>().strength(-30))
      .force("collision", d3.forceCollide<SimNode>(NODE_RADIUS + 2))
      .force("cluster", clusterForceTyped)
      .alphaDecay(prefersReducedMotion ? 1 : 0.04);

    // Draw cluster labels (network ids) as background text
    const cols = Math.ceil(Math.sqrt(networks.length));
    const colWidth = width / cols;
    const rowHeight = HEIGHT / Math.ceil(networks.length / cols);

    networks.forEach((net, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = colWidth * col + colWidth / 2;
      const cy = rowHeight * row + rowHeight / 2;

      // Cluster hull circle (decorative background)
      svg
        .append("circle")
        .attr("cx", cx)
        .attr("cy", cy)
        .attr("r", CLUSTER_PADDING + Math.sqrt(net.nodes.length) * 8)
        .attr("fill", "color-mix(in srgb, var(--color-border) 30%, transparent)")
        .attr("stroke", net.hasDeficit ? "var(--color-danger)" : "var(--color-border)")
        .attr("stroke-width", net.hasDeficit ? 1.5 : 1)
        .attr("stroke-dasharray", net.hasDeficit ? "4 3" : "none");

      // Network label
      svg
        .append("text")
        .attr("x", cx)
        .attr("y", cy - CLUSTER_PADDING - Math.sqrt(net.nodes.length) * 8 + 14)
        .attr("text-anchor", "middle")
        .attr("fill", "var(--color-text-muted)")
        .attr("font-size", "11")
        .attr("font-family", "var(--font-mono, monospace)")
        .text(`Net ${idx + 1} · ${net.totalOutput}/${net.totalInput} hp`);
    });

    // Draw nodes
    const nodeGroup = svg
      .selectAll<SVGCircleElement, SimNode>("circle.node")
      .data(simNodes, (d) => d.id)
      .enter()
      .append("circle")
      .attr("class", "node")
      .attr("r", NODE_RADIUS)
      .attr("fill", (d) => colorForKind(d.kind))
      .attr("stroke", "rgba(0,0,0,0.2)")
      .attr("stroke-width", 0.5)
      .attr("cx", (d) => d.x ?? 0)
      .attr("cy", (d) => d.y ?? 0);

    // Tooltip event handlers (pointer:fine only)
    if (isPointerFine) {
      nodeGroup
        .on("mouseenter", function (event: MouseEvent, d: SimNode) {
          const rect = svgRef.current?.getBoundingClientRect();
          if (rect === undefined || rect === null) return;
          setTooltip({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
            node: d,
          });
        })
        .on("mousemove", function (event: MouseEvent) {
          const rect = svgRef.current?.getBoundingClientRect();
          if (rect === undefined || rect === null) return;
          setTooltip((prev) =>
            prev !== null
              ? { ...prev, x: event.clientX - rect.left, y: event.clientY - rect.top }
              : null
          );
        })
        .on("mouseleave", function () {
          setTooltip(null);
        });
    }

    // Tick — update node positions
    simulation.on("tick", () => {
      nodeGroup.attr("cx", (d) => d.x ?? 0).attr("cy", (d) => d.y ?? 0);
    });

    return () => {
      simulation.stop();
    };
  }, [networks, width, isPointerFine, prefersReducedMotion]);

  useEffect(() => {
    const cleanup = draw();
    return () => {
      if (typeof cleanup === "function") cleanup();
    };
  }, [draw]);

  // Empty guard
  if (networks.length === 0) return <></>;

  return (
    <div
      style={{
        padding: "20px 24px",
        borderRadius: "var(--radius-card)",
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Heading */}
      <p
        style={{
          fontFamily: "var(--font-display)",
          fontSize: "0.6875rem",
          fontWeight: 600,
          color: "var(--color-text-muted)",
          marginBottom: "12px",
          textTransform: "uppercase",
          letterSpacing: "0.08em",
        } as React.CSSProperties}
      >
        {ariaSummaryLabel}
      </p>

      {/* Legend */}
      <div
        style={{
          display: "flex",
          gap: "16px",
          marginBottom: "12px",
          flexWrap: "wrap",
        }}
      >
        {(["producer-constant", "producer-variable", "consumer"] as PowerNodeKind[]).map(
          (kind) => (
            <span
              key={kind}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "0.75rem",
                color: "var(--color-text-muted)",
                fontFamily: "var(--font-sans)",
              }}
            >
              <span
                style={{
                  width: "10px",
                  height: "10px",
                  borderRadius: "50%",
                  background: colorForKind(kind),
                  display: "inline-block",
                  flexShrink: 0,
                }}
                aria-hidden
              />
              {kindLabels[kind]}
            </span>
          )
        )}
      </div>

      {/* SVG canvas */}
      <div ref={containerRef} style={{ position: "relative" }}>
        <svg
          ref={svgRef}
          role="img"
          aria-label={ariaSummaryLabel}
          width={width}
          height={HEIGHT}
          style={{ display: "block", overflow: "visible" }}
        />

        {/* HTML tooltip overlay */}
        {tooltip !== null && (
          <div
            role="tooltip"
            style={{
              position: "absolute",
              left: tooltip.x + 12,
              top: tooltip.y - 8,
              background: "var(--color-surface)",
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-chip, 6px)",
              padding: "8px 12px",
              pointerEvents: "none",
              boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
              zIndex: 10,
              maxWidth: "200px",
            }}
          >
            <p
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: "0.75rem",
                fontWeight: 600,
                color: "var(--color-text)",
                marginBottom: "4px",
              }}
            >
              {tooltip.node.templateName.replace(/([A-Z])/g, " $1").trim()}
            </p>
            <p
              style={{
                fontFamily: "var(--font-sans)",
                fontSize: "0.6875rem",
                color: "var(--color-text-muted)",
              }}
            >
              {kindLabels[tooltip.node.kind]}
            </p>
            {tooltip.node.output > 0 && (
              <p
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: "0.6875rem",
                  color: "var(--color-accent)",
                }}
              >
                +{tooltip.node.output} hp
              </p>
            )}
            {tooltip.node.input > 0 && (
              <p
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: "0.6875rem",
                  color: "var(--color-danger)",
                }}
              >
                -{tooltip.node.input} hp
              </p>
            )}
          </div>
        )}
      </div>

      {/* SR-only accessible table */}
      <table className="sr-only">
        <caption>{ariaSummaryLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Network</th>
            <th scope="col">Nodes</th>
            <th scope="col">Output (hp)</th>
            <th scope="col">Input (hp)</th>
            <th scope="col">Deficit</th>
          </tr>
        </thead>
        <tbody>
          {networks.map((net, idx) => (
            <tr key={net.id}>
              <td>Network {idx + 1}</td>
              <td>{net.nodes.length}</td>
              <td>{net.totalOutput}</td>
              <td>{net.totalInput}</td>
              <td>{net.hasDeficit ? net.deficit : 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
