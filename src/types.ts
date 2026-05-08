export interface Vertex {
  id: string;
  x?: number;
  y?: number;
  z?: number;
  compute?: string;
  of?: string[];
  from?: string;
  to?: string;
  vector?: [number, number, number];
  point?: string;
  plane?: string[];
  line?: string[];
  line1?: string[];
  line2?: string[];
  edge?: string[];
  face?: string[];
  base?: string[];
  height?: number;
  m?: number;
  n?: number;
  t?: number;
  k?: number;
  center?: string;
  radius?: number;
  angle?: number;
  plane_normal?: [number, number, number];
  axis_point?: string;
  axis_dir?: [number, number, number];
  label?: string;
  label_offset?: [number, number, number];
  show_label?: boolean;
}

export interface Edge {
  from: string;
  to: string;
  style?: 'solid' | 'dashed' | 'dotted';
  color?: string;
  width?: number;
  label?: string;
  label_offset?: number;
  arrow?: boolean;
}

export interface Face {
  vertices: string[];
  opacity?: number;
  color?: string;
  side?: 'front' | 'back' | 'double';
}

export interface Annotation {
  type: string;
  a?: string;
  vertex?: string;
  b?: string;
  label?: string;
  radius?: number;
  from?: string;
  to?: string;
  side?: number;
  edge?: [string, string];
  count?: number;
  rank?: number;
  center?: string;
  from_angle?: number;
  to_angle?: number;
  plane_normal?: [number, number, number];
  style?: string;
  color?: string;
}

export interface Camera {
  azimuth?: number;
  elevation?: number;
  distance?: number;
  target?: [number, number, number];
}

export interface GlobalStyle {
  face_opacity?: number;
  edge_color?: string;
  vertex_color?: string;
  label_size?: number;
  background?: string;
  axes?: boolean;
}

export interface Scene {
  vertices: Vertex[];
  edges: Edge[];
  faces: Face[];
  annotations: Annotation[];
  camera?: Camera;
  style?: GlobalStyle;
}
