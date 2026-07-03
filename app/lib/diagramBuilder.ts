import type { ExcalidrawElement, ExcalidrawGenericElement, ExcalidrawTextElement, ExcalidrawArrowElement } from "@excalidraw/excalidraw/element/types";

// Type definitions for simplified schema returned by AI
export interface SimplifiedNode {
  type: "rectangle" | "ellipse" | "diamond";
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string;
  strokeColor?: string;
  backgroundColor?: string;
}

export interface SimplifiedArrow {
  type: "arrow";
  id: string;
  from: string;
  to: string;
  label?: string;
  strokeColor?: string;
}

export type SimplifiedElement = SimplifiedNode | SimplifiedArrow;

// Helper to generate unique ID
const generateId = () => Math.random().toString(36).substring(2, 11);

// Helper to generate a random seed/nonce for Excalidraw's rough.js rendering
const generateSeed = () => Math.floor(Math.random() * 1000000);

export function parseDiagramMarkdown(text: string): SimplifiedElement[] | null {
  try {
    const regex = /```json\s*([\s\S]*?)\s*```/;
    const match = text.match(regex);
    if (!match) return null;

    const parsed = JSON.parse(match[1].trim());
    if (Array.isArray(parsed)) {
      return parsed as SimplifiedElement[];
    }
    return null;
  } catch (err) {
    console.error("Failed to parse diagram JSON from AI response:", err);
    return null;
  }
}

export function buildExcalidrawElements(
  simplified: SimplifiedElement[],
  offsetX = 0,
  offsetY = 0
): ExcalidrawElement[] {
  const result: ExcalidrawElement[] = [];

  // 1. Keep track of built nodes to resolve arrow coordinates and bindings
  const nodeMap = new Map<string, ExcalidrawGenericElement>();
  const arrowConnections = new Map<string, { arrowId: string; type: "arrow" }[]>();

  const registerBoundElement = (nodeId: string, arrowId: string) => {
    if (!arrowConnections.has(nodeId)) {
      arrowConnections.set(nodeId, []);
    }
    arrowConnections.get(nodeId)!.push({ arrowId, type: "arrow" });
  };

  // 2. Build nodes first (rectangles, ellipses, diamonds)
  const nodes = simplified.filter((el) => el.type !== "arrow") as SimplifiedNode[];
  const arrows = simplified.filter((el) => el.type === "arrow") as SimplifiedArrow[];

  for (const node of nodes) {
    const parentId = node.id || generateId();
    const seed = generateSeed();
    const nonce = generateSeed();

    const nodeX = node.x + offsetX;
    const nodeY = node.y + offsetY;
    const width = node.width || 150;
    const height = node.height || 80;

    let textElement: ExcalidrawTextElement | null = null;
    const textId = `${parentId}-text`;

    // If node has a label, create a bound text element centered inside
    if (node.label) {
      const text = node.label;
      const fontSize = 16;
      // Approximate text dimensions
      const textWidth = Math.min(width - 16, text.length * 8.5);
      const textHeight = 20;

      textElement = {
        id: textId,
        type: "text",
        x: nodeX + (width - textWidth) / 2,
        y: nodeY + (height - textHeight) / 2,
        width: textWidth,
        height: textHeight,
        strokeColor: node.strokeColor || "#27272a",
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth: 1,
        strokeStyle: "solid",
        roundness: null,
        roughness: 0,
        opacity: 100,
        angle: 0,
        seed: generateSeed(),
        version: 1,
        versionNonce: generateSeed(),
        index: null,
        isDeleted: false,
        groupIds: [],
        frameId: null,
        boundElements: null,
        updated: Date.now(),
        link: null,
        locked: false,
        fontSize,
        fontFamily: 1, // Standard Sans-serif
        text,
        textAlign: "center",
        verticalAlign: "middle",
        containerId: parentId,
        originalText: text,
        autoResize: true,
        lineHeight: 1.2 as any,
        customData: { aiGenerated: true }
      };
    }

    const excalidrawNode: ExcalidrawGenericElement = {
      id: parentId,
      type: node.type,
      x: nodeX,
      y: nodeY,
      width,
      height,
      strokeColor: node.strokeColor || "#27272a",
      backgroundColor: node.backgroundColor || "transparent",
      fillStyle: node.backgroundColor ? "solid" : "hachure",
      strokeWidth: 2,
      strokeStyle: "solid",
      roundness: node.type === "rectangle" ? { type: 3 } : null,
      roughness: 1,
      opacity: 100,
      angle: 0,
      seed,
      version: 1,
      versionNonce: nonce,
      index: null,
      isDeleted: false,
      groupIds: [],
      frameId: null,
      boundElements: textElement ? [{ id: textId, type: "text" }] : null,
      updated: Date.now(),
      link: null,
      locked: false,
      customData: { aiGenerated: true, aiId: node.id }
    };

    // Store mapped original AI ID to the newly generated parent Excalidraw element
    nodeMap.set(node.id, excalidrawNode);
    result.push(excalidrawNode);
    if (textElement) {
      result.push(textElement);
    }
  }

  // 3. Build arrows
  const arrowGroups = new Map<string, SimplifiedArrow[]>();
  for (const arrow of arrows) {
    const key = [arrow.from, arrow.to].sort().join("<->");
    if (!arrowGroups.has(key)) {
      arrowGroups.set(key, []);
    }
    arrowGroups.get(key)!.push(arrow);
  }

  for (const [key, group] of arrowGroups.entries()) {
    const L = group.length;
    for (let i = 0; i < L; i++) {
      const arrow = group[i];
      const fromNode = nodeMap.get(arrow.from);
      const toNode = nodeMap.get(arrow.to);

      if (!fromNode || !toNode) {
        console.warn(`Arrow source or target not found: ${arrow.from} -> ${arrow.to}`);
        continue;
      }

      const arrowId = arrow.id || generateId();

      // Calculate centers
      const cx1 = fromNode.x + fromNode.width / 2;
      const cy1 = fromNode.y + fromNode.height / 2;
      const cx2 = toNode.x + toNode.width / 2;
      const cy2 = toNode.y + toNode.height / 2;

      const adx = cx2 - cx1;
      const ady = cy2 - cy1;

      let startX = cx1;
      let startY = cy1;
      let endX = cx2;
      let endY = cy2;

      const isHorizontal = Math.abs(adx) > Math.abs(ady);

      if (isHorizontal) {
        // Horizontal connection
        if (adx > 0) {
          startX = fromNode.x + fromNode.width;
          startY = fromNode.y + fromNode.height / 2;
          endX = toNode.x;
          endY = toNode.y + toNode.height / 2;
        } else {
          startX = fromNode.x;
          startY = fromNode.y + fromNode.height / 2;
          endX = toNode.x + toNode.width;
          endY = toNode.y + toNode.height / 2;
        }
      } else {
        // Vertical connection
        if (ady > 0) {
          startX = fromNode.x + fromNode.width / 2;
          startY = fromNode.y + fromNode.height;
          endX = toNode.x + toNode.width / 2;
          endY = toNode.y;
        } else {
          startX = fromNode.x + fromNode.width / 2;
          startY = fromNode.y;
          endX = toNode.x + toNode.width / 2;
          endY = toNode.y + toNode.height;
        }
      }

      // Apply offset for multiple connections between the same nodes
      if (L > 1) {
        const offset = (i - (L - 1) / 2) * 30; // space arrows by 30px
        if (isHorizontal) {
          startY += offset;
          endY += offset;
        } else {
          startX += offset;
          endX += offset;
        }
      }

      const dx = endX - startX;
      const dy = endY - startY;

      // Register connections in boundElements of source and target shapes
      registerBoundElement(fromNode.id, arrowId);
      registerBoundElement(toNode.id, arrowId);

      const excalidrawArrow: ExcalidrawArrowElement = {
        id: arrowId,
        type: "arrow",
        x: startX,
        y: startY,
        width: Math.abs(dx),
        height: Math.abs(dy),
        strokeColor: arrow.strokeColor || "#27272a",
        backgroundColor: "transparent",
        fillStyle: "hachure",
        strokeWidth: 2,
        strokeStyle: "solid",
        roundness: { type: 2 }, // Curved arrow style
        roughness: 1,
        opacity: 100,
        angle: 0,
        seed: generateSeed(),
        version: 1,
        versionNonce: generateSeed(),
        index: null,
        isDeleted: false,
        groupIds: [],
        frameId: null,
        boundElements: null,
        updated: Date.now(),
        link: null,
        locked: false,
        points: [
          [0, 0],
          [dx, dy],
        ],
        lastCommittedPoint: null,
        startBinding: {
          elementId: fromNode.id,
          focus: 0,
          gap: 6,
        },
        endBinding: {
          elementId: toNode.id,
          focus: 0,
          gap: 6,
        },
        startArrowhead: null,
        endArrowhead: "arrow",
        elbowed: false,
        customData: { aiGenerated: true, aiId: arrow.id }
      };

      result.push(excalidrawArrow);

      // If arrow has a label, create a text element centered along the arrow path
      if (arrow.label) {
        const text = arrow.label;
        const textId = `${arrowId}-label`;
        const fontSize = 12;
        const textWidth = text.length * 6.5;
        const textHeight = 16;

        // Position the label slightly above the midpoint of the arrow
        const midX = startX + dx / 2 - textWidth / 2;
        const midY = startY + dy / 2 - textHeight / 2 - 12;

        const arrowLabelText: ExcalidrawTextElement = {
          id: textId,
          type: "text",
          x: midX,
          y: midY,
          width: textWidth,
          height: textHeight,
          strokeColor: arrow.strokeColor || "#71717a",
          backgroundColor: "transparent",
          fillStyle: "solid",
          strokeWidth: 1,
          strokeStyle: "solid",
          roundness: null,
          roughness: 0,
          opacity: 100,
          angle: 0,
          seed: generateSeed(),
          version: 1,
          versionNonce: generateSeed(),
          index: null,
          isDeleted: false,
          groupIds: [],
          frameId: null,
          boundElements: null,
          updated: Date.now(),
          link: null,
          locked: false,
          fontSize,
          fontFamily: 1,
          text,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: null,
          originalText: text,
          autoResize: true,
          lineHeight: 1.2 as any,
          customData: { aiGenerated: true }
        };

        result.push(arrowLabelText);
      }
    }
  }

  // Update boundElements inside source/target nodes to include the arrow IDs
  for (const node of result) {
    const arrows = arrowConnections.get(node.id);
    if (arrows) {
      const bound = (node.boundElements || []) as any[];
      // Filter out duplicate arrows
      for (const arrow of arrows) {
        if (!bound.some((b) => b.id === arrow.arrowId)) {
          bound.push({ id: arrow.arrowId, type: "arrow" });
        }
      }
      (node as any).boundElements = bound;
    }
  }

  return result;
}

export function serializeExcalidrawToSimplified(
  elements: readonly ExcalidrawElement[]
): SimplifiedElement[] {
  const result: SimplifiedElement[] = [];

  // Filter only active, non-deleted, AI-generated elements
  const aiElements = elements.filter(
    (el) => !el.isDeleted && el.customData?.aiGenerated === true
  );

  // Separate nodes, text elements, and arrows
  const nodes = aiElements.filter(
    (el) => el.type === "rectangle" || el.type === "ellipse" || el.type === "diamond"
  ) as ExcalidrawGenericElement[];

  const texts = aiElements.filter((el) => el.type === "text") as ExcalidrawTextElement[];
  const arrows = aiElements.filter((el) => el.type === "arrow") as ExcalidrawArrowElement[];

  // Map nodes
  for (const node of nodes) {
    const originalAiId = node.customData?.aiId || node.id;
    // Find bound text label
    const boundTextEl = texts.find((t) => t.containerId === node.id);

    result.push({
      type: node.type as any,
      id: originalAiId,
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      label: boundTextEl ? boundTextEl.text : undefined,
      strokeColor: node.strokeColor,
      backgroundColor: node.backgroundColor,
    });
  }

  // Map arrows
  for (const arrow of arrows) {
    const originalAiId = arrow.customData?.aiId || arrow.id;
    // Resolve from/to node IDs
    const fromEl = elements.find((el) => el.id === arrow.startBinding?.elementId);
    const toEl = elements.find((el) => el.id === arrow.endBinding?.elementId);

    if (!fromEl || !toEl) continue;

    // Resolve original AI IDs if available
    const fromId = fromEl.customData?.aiId || fromEl.id;
    const toId = toEl.customData?.aiId || toEl.id;

    // Find any text element representing the arrow label near midpoint
    const midX = arrow.x + (arrow.points[1]?.[0] || 0) / 2;
    const midY = arrow.y + (arrow.points[1]?.[1] || 0) / 2;

    const labelTextEl = texts.find((t) => {
      if (t.containerId) return false;
      const dx = t.x + t.width / 2 - midX;
      const dy = t.y + t.height / 2 - midY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      return distance < 60; // close to midpoint
    });

    result.push({
      type: "arrow",
      id: originalAiId,
      from: fromId,
      to: toId,
      label: labelTextEl ? labelTextEl.text : undefined,
      strokeColor: arrow.strokeColor,
    });
  }

  return result;
}
