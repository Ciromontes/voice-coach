/**
 * Helper para captura de audio del navegador con VAD (Voice Activity Detection) simple.
 *
 * Uso:
 *   const capture = new AudioCapture();
 *   await capture.start();
 *   capture.onAudioReady = (blob) => { ... enviar a backend ... };
 *   capture.startRecording(); // o usar el VAD automático
 */

export type RecordingState = 'idle' | 'recording' | 'processing';

export interface AudioCaptureOptions {
  /** Tiempo de silencio en ms para considerar que el usuario terminó de hablar (VAD) */
  silenceThreshold?: number;
  /** Nivel mínimo de volumen para considerar que hay actividad de voz (0-255) */
  volumeThreshold?: number;
  /** Usar VAD automático (true) o modo manual con startRecording/stopRecording (false) */
  autoDetectSilence?: boolean;
}

export class AudioCapture {
  private mediaStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private silenceTimer: NodeJS.Timeout | null = null;
  private vadCheckInterval: NodeJS.Timeout | null = null;

  private options: Required<AudioCaptureOptions>;
  private _state: RecordingState = 'idle';
  private audioChunks: Blob[] = [];

  /** Callback cuando hay un blob de audio listo para enviar */
  onAudioReady?: (blob: Blob, mimeType: string) => void | Promise<void>;

  /** Callback cuando cambia el estado de grabación */
  onStateChange?: (state: RecordingState) => void;

  /** Solo ayuda visual. No detiene la grabación ni transmite datos. */
  onPause?: (paused: boolean) => void;

  onError?: (message: string) => void;

  private fail(message: string) {
    this.stop();
    this.onError?.(message);
  }

  constructor(options: AudioCaptureOptions = {}) {
    this.options = {
      silenceThreshold: options.silenceThreshold ?? 1500, // 1.5s de silencio
      volumeThreshold: options.volumeThreshold ?? 20,     // nivel mínimo de volumen
      autoDetectSilence: options.autoDetectSilence ?? true,
    };
  }

  get state(): RecordingState {
    return this._state;
  }

  private setState(state: RecordingState) {
    this._state = state;
    this.onStateChange?.(state);
  }

  /** Solicitar permiso de micrófono e inicializar el stream */
  async start(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('Abre la app por HTTPS en un navegador compatible con grabación.');
    }
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      // Configurar análisis de volumen para VAD
      if (this.options.autoDetectSilence) {
        this.audioContext = new AudioContext();
        const source = this.audioContext.createMediaStreamSource(this.mediaStream);
        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = 512;
        source.connect(this.analyser);
      }

      console.log('[AudioCapture] Micrófono inicializado');
    } catch (err) {
      this.stop();
      const messages: Record<string, string> = {
        NotAllowedError: 'Permite el micrófono en los permisos del sitio y del sistema. Vuelve a tocar para hablar.',
        NotFoundError: 'No se encontró un micrófono. Conecta uno y vuelve a intentarlo.',
        NotReadableError: 'No se pudo abrir el micrófono. Revisa la entrada de audio y cierra otras apps que lo usen.',
      };
      throw new Error(messages[err instanceof Error ? err.name : ''] ??
        'No se pudo activar el micrófono. Vuelve a intentarlo o usa el texto.');
    }
  }

  /** Iniciar grabación manualmente (modo push-to-talk) */
  startRecording(): void {
    if (!this.mediaStream) {
      throw new Error('Debes llamar a start() primero');
    }

    if (this._state === 'recording') {
      console.warn('[AudioCapture] Ya está grabando');
      return;
    }

    this.audioChunks = [];

    const track = this.mediaStream.getAudioTracks()[0];
    const disconnected = 'Micrófono desconectado o silenciado. Revisa la entrada y vuelve a tocar para hablar.';
    if (!track || track.readyState !== 'live' || !track.enabled || track.muted) {
      return this.fail(disconnected);
    }
    track.onended = track.onmute = () => this.fail(disconnected);
    const mimeType = this.getSupportedMimeType();
    this.mediaRecorder = new MediaRecorder(this.mediaStream, { mimeType });

    this.mediaRecorder.onerror = () => this.fail('Falló la grabación. Vuelve a tocar para hablar.');
    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        this.audioChunks.push(event.data);
      }
    };

    this.mediaRecorder.onstop = () => {
      this.handleRecordingStop();
    };

    this.mediaRecorder.start();
    this.setState('recording');

    // Si VAD automático está activado, monitorear el volumen
    if (this.options.autoDetectSilence) {
      this.startVAD();
    }

    if (!this.options.autoDetectSilence) this.watchPauses();
    console.log('[AudioCapture] Grabación iniciada');
  }

  /** Detener grabación manualmente */
  stopRecording(): void {
    if (this._state !== 'recording' || !this.mediaRecorder) {
      return;
    }

    this.stopVAD();
    if (this.mediaRecorder.state !== 'inactive') this.mediaRecorder.stop();
    console.log('[AudioCapture] Grabación detenida manualmente');
  }

  /** Detener captura y liberar recursos */
  stop(): void {
    this.stopVAD();
    const recorder = this.mediaRecorder;
    if (recorder) {
      recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
      if (recorder.state !== 'inactive') recorder.stop();
      this.mediaRecorder = null;
    }
    this.audioChunks = [];
    this.releaseStream();
    this.setState('idle');
  }

  private releaseStream() {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => {
        track.onended = track.onmute = null;
        track.stop();
      });
      this.mediaStream = null;
    }

    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }

    this.analyser = null;

  }

  private lastSound?: number;

  // Without a running analyser, preserve manual recordings until the hard limit.
  get speaking() {
    return this.lastSound === undefined || this.audioContext?.state !== 'running' ||
      performance.now() - this.lastSound < 1400;
  }

  private watchPauses() {
    if (!this.mediaStream || typeof AudioContext === 'undefined') return;
    try {
      const context = this.audioContext = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      context.createMediaStreamSource(this.mediaStream).connect(analyser);
      void context.resume().catch(() => undefined);
      const samples = new Float32Array(analyser.fftSize);
      let quietSince = performance.now();
      this.lastSound = -Infinity;
      let visible = false;
      this.vadCheckInterval = setInterval(() => {
        const now = performance.now();
        if (context.state !== 'running') {
          quietSince = now;
          return;
        }
        analyser.getFloatTimeDomainData(samples);
        let power = 0;
        for (const sample of samples) power += sample * sample;
        if (Math.sqrt(power / samples.length) > 0.009) this.lastSound = quietSince = now;
        const paused = now - quietSince >= 5500;
        if (visible !== paused) {
          visible = paused;
          this.onPause?.(paused);
        }
      }, 120);
    } catch {
      // Si falla Web Audio, MediaRecorder sigue funcionando en modo manual.
    }
  }

  /** Monitorear volumen y detectar silencio (VAD simple) */
  private startVAD(): void {
    if (!this.analyser) return;

    this.vadCheckInterval = setInterval(() => {
      if (!this.analyser || this._state !== 'recording') {
        this.stopVAD();
        return;
      }

      const volume = this.getVolume();

      if (volume > this.options.volumeThreshold) {
        // Hay actividad de voz, reiniciar el timer de silencio
        if (this.silenceTimer) {
          clearTimeout(this.silenceTimer);
          this.silenceTimer = null;
        }
      } else {
        // Silencio detectado
        if (!this.silenceTimer) {
          this.silenceTimer = setTimeout(() => {
            console.log('[AudioCapture] Silencio detectado, deteniendo grabación');
            this.stopRecording();
          }, this.options.silenceThreshold);
        }
      }
    }, 100); // Chequear cada 100ms
  }

  private stopVAD(): void {
    this.onPause?.(false);
    if (this.vadCheckInterval) {
      clearInterval(this.vadCheckInterval);
      this.vadCheckInterval = null;
    }

    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
  }

  /** Calcular volumen actual del micrófono (0-255) */
  private getVolume(): number {
    if (!this.analyser) return 0;

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(dataArray);

    // Promedio del volumen de todas las frecuencias
    const sum = dataArray.reduce((acc, val) => acc + val, 0);
    return sum / dataArray.length;
  }

  /** Manejar el final de la grabación */
  private async handleRecordingStop(): Promise<void> {
    this.releaseStream();
    this.setState('processing');

    if (this.audioChunks.length === 0) {
      this.onError?.('No se grabó audio. Vuelve a tocar para hablar.');
      this.setState('idle');
      return;
    }

    const mimeType = this.mediaRecorder?.mimeType ?? 'audio/webm';
    const blob = new Blob(this.audioChunks, { type: mimeType });

    console.log(`[AudioCapture] Blob de audio listo: ${blob.size} bytes, ${mimeType}`);

    this.audioChunks = [];
    try {
      await this.onAudioReady?.(blob, mimeType);
    } finally {
      this.setState('idle');
    }
  }

  /** Determinar el mejor formato de audio soportado por el navegador */
  private getSupportedMimeType(): string {
    const types = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4',
    ];

    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        console.log(`[AudioCapture] Usando formato: ${type}`);
        return type;
      }
    }

    console.warn('[AudioCapture] Usando formato por defecto (puede no ser compatible)');
    return '';
  }
}
