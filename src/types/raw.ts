export type RawTimePair =
  | [number, number]
  | [number, number, string | null]
  | [number, number, string | null, number | null]
  | [number, number, string | null, number | null, number | null];

export interface RawSourceLog {
  thread: number;
  experiment_id: number | null;
  iteration_id: number | null;
  source_node_id: number | null;
  send_times: RawTimePair[];
  total_bytes: number;
  total_compressed_bytes?: number | null;
  compression_ratio?: number | null;
  start_time: number;
  end_time: number;
  gbps: string;
  mbps: string;
}

export interface RawProcessingLog {
  experiment_id: number | null;
  iteration_id: number | null;
  source_node_id: number | null;
  thread_id: number | null;
  input_bytes: number;
  output_bytes?: number;
  output_compressed_bytes?: number | null;
  output_compression_ratio?: number | null;
  received_bytes?: number;
  input_rows?: number;
  output_rows?: number;
  filtered_ratio?: number;
  filtered_ratio_rows?: number;
  start_time: number;
  end_time?: number;
  total_time?: number;
  duration: number;
  MBps: string;
  Gbps: string;
  receiving: number;
  decoding?: number;
  querying: number;
  encoding?: number;
  sending: number;
  queue_wait?: number;
  forward_times: RawTimePair[];
}

export interface RawSinkLog {
  experiment_id: number | null;
  iteration_id: number | null;
  source_node_id: number | null;
  thread_id: number | null;
  received_bytes: number;
  start_time: number;
  duration: number;
  MBps: string;
  Gbps: string;
  receive_times: RawTimePair[];
  work_times: RawTimePair[];
  end_time: number;
}
