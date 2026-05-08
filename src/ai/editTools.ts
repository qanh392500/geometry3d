import type { Scene, Vertex, Edge, Annotation } from '../types';

// Tool definitions gửi lên DeepInfra Function Calling
export const EDIT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'add_vertex',
      description: 'Thêm một đỉnh mới (tường minh hoặc tính toán) vào scene',
      parameters: {
        type: 'object',
        properties: {
          vertex: {
            type: 'object',
            description: 'Vertex object theo schema, ví dụ: {id:"M", compute:"midpoint", of:["A","B"]} hoặc {id:"P", x:1, y:2, z:0}',
            properties: { id: { type: 'string' } },
            required: ['id'],
            additionalProperties: true,
          },
        },
        required: ['vertex'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'remove_vertex',
      description: 'Xóa một đỉnh và tất cả các cạnh, mặt, annotation liên quan',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'ID của đỉnh cần xóa' },
        },
        required: ['id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'add_edge',
      description: 'Thêm một cạnh mới giữa hai đỉnh đã tồn tại',
      parameters: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          to: { type: 'string' },
          style: { type: 'string', enum: ['solid', 'dashed', 'dotted'] },
          color: { type: 'string', description: 'Màu hex, ví dụ #ff0000' },
          label: { type: 'string' },
        },
        required: ['from', 'to'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'remove_edge',
      description: 'Xóa một cạnh giữa hai đỉnh',
      parameters: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          to: { type: 'string' },
        },
        required: ['from', 'to'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_edge',
      description: 'Cập nhật thuộc tính của một cạnh (màu, style, label)',
      parameters: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          to: { type: 'string' },
          style: { type: 'string', enum: ['solid', 'dashed', 'dotted'] },
          color: { type: 'string' },
          label: { type: 'string' },
        },
        required: ['from', 'to'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'add_annotation',
      description: 'Thêm một annotation (right_angle_mark, angle_mark, distance_label, tick_mark, parallel_mark, arc_sector)',
      parameters: {
        type: 'object',
        properties: {
          annotation: {
            type: 'object',
            properties: { type: { type: 'string' } },
            required: ['type'],
            additionalProperties: true,
          },
        },
        required: ['annotation'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'remove_annotation',
      description: 'Xóa annotation theo index (0-based)',
      parameters: {
        type: 'object',
        properties: {
          index: { type: 'number', description: 'Vị trí trong mảng annotations' },
        },
        required: ['index'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_camera',
      description: 'Thay đổi góc nhìn camera',
      parameters: {
        type: 'object',
        properties: {
          azimuth: { type: 'number' },
          elevation: { type: 'number' },
          distance: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'rebuild_scene',
      description: 'Viết lại toàn bộ scene khi thay đổi phức tạp (đổi loại hình, thay đổi nhiều đỉnh/cạnh cùng lúc)',
      parameters: {
        type: 'object',
        properties: {
          scene: {
            type: 'object',
            description: 'Scene object hoàn chỉnh với vertices, edges, faces, annotations, camera',
            properties: {
              vertices: { type: 'array', items: { type: 'object' } },
              edges: { type: 'array', items: { type: 'object' } },
              faces: { type: 'array', items: { type: 'object' } },
              annotations: { type: 'array', items: { type: 'object' } },
              camera: { type: 'object' },
            },
            required: ['vertices', 'edges', 'faces', 'annotations'],
          },
        },
        required: ['scene'],
      },
    },
  },
];

// Apply một tool call lên scene hiện tại, trả về scene mới
export function applyToolCall(scene: Scene, name: string, args: Record<string, unknown>): Scene {
  const s: Scene = {
    vertices: [...scene.vertices],
    edges: [...scene.edges],
    faces: [...scene.faces],
    annotations: [...scene.annotations],
    camera: scene.camera,
  };

  switch (name) {
    case 'add_vertex': {
      const v = args.vertex as Vertex;
      if (!s.vertices.find(x => x.id === v.id)) {
        s.vertices = [...s.vertices, v];
      }
      break;
    }

    case 'remove_vertex': {
      const id = args.id as string;
      s.vertices = s.vertices.filter(v => v.id !== id);
      s.edges = s.edges.filter(e => e.from !== id && e.to !== id);
      s.faces = s.faces.filter(f => !f.vertices.includes(id));
      s.annotations = s.annotations.filter(a =>
        a.a !== id && a.b !== id && a.vertex !== id &&
        a.from !== id && a.to !== id && a.center !== id
      );
      break;
    }

    case 'add_edge': {
      const { from, to, style, color, label } = args as Partial<Edge>;
      const exists = s.edges.find(e =>
        (e.from === from && e.to === to) || (e.from === to && e.to === from)
      );
      if (!exists) {
        s.edges = [...s.edges, { from: from!, to: to!, style, color, label }];
      }
      break;
    }

    case 'remove_edge': {
      const { from, to } = args as { from: string; to: string };
      s.edges = s.edges.filter(e =>
        !((e.from === from && e.to === to) || (e.from === to && e.to === from))
      );
      break;
    }

    case 'update_edge': {
      const { from, to, ...rest } = args as Partial<Edge> & { from: string; to: string };
      s.edges = s.edges.map(e => {
        if ((e.from === from && e.to === to) || (e.from === to && e.to === from)) {
          return { ...e, ...rest };
        }
        return e;
      });
      break;
    }

    case 'add_annotation': {
      s.annotations = [...s.annotations, args.annotation as Annotation];
      break;
    }

    case 'remove_annotation': {
      const idx = args.index as number;
      s.annotations = s.annotations.filter((_, i) => i !== idx);
      break;
    }

    case 'update_camera': {
      s.camera = { ...s.camera, ...args };
      break;
    }

    case 'rebuild_scene': {
      return args.scene as Scene;
    }
  }

  return s;
}

// Apply nhiều tool calls liên tiếp
export function applyToolCalls(
  scene: Scene,
  calls: Array<{ name: string; arguments: string }>
): Scene {
  let current = scene;
  for (const call of calls) {
    try {
      const args = JSON.parse(call.arguments) as Record<string, unknown>;
      current = applyToolCall(current, call.name, args);
    } catch {
      console.warn('[editTools] Lỗi parse args cho tool:', call.name, call.arguments);
    }
  }
  return current;
}
