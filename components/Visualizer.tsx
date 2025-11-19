import React, { useEffect, useRef } from 'react';

interface VisualizerProps {
  isActive: boolean;
  inputVolume: number; // 0 to 1
  outputVolume: number; // 0 to 1
}

const Visualizer: React.FC<VisualizerProps> = ({ isActive, inputVolume, outputVolume }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;
    let time = 0;

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      
      ctx.clearRect(0, 0, width, height);

      if (!isActive) {
        // Idle state: flat line or subtle pulse
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height / 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 2;
        ctx.stroke();
        return;
      }

      // Determine which volume is dominant
      const volume = Math.max(inputVolume * 3, outputVolume); // Boost input slightly for visibility
      
      // Draw simple waveform simulation
      ctx.beginPath();
      ctx.moveTo(0, height / 2);

      // Gradient for the wave
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, '#F59E0B'); // Amber-500
      gradient.addColorStop(0.5, '#EF4444'); // Red-500
      gradient.addColorStop(1, '#EC4899'); // Pink-500
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 3;

      for (let x = 0; x < width; x++) {
        // Combine sine waves to simulate voice activity based on volume
        const y = height / 2 + 
                  Math.sin(x * 0.05 + time) * (volume * 40) * Math.sin(x * 0.02) +
                  Math.sin(x * 0.1 + time * 2) * (volume * 20);
        ctx.lineTo(x, y);
      }
      
      ctx.stroke();
      time += 0.2; // Speed of wave
      animationId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [isActive, inputVolume, outputVolume]);

  return (
    <div className="w-full h-32 bg-slate-900/50 rounded-xl overflow-hidden border border-slate-700 shadow-inner backdrop-blur-sm">
      <canvas 
        ref={canvasRef} 
        width={600} 
        height={128} 
        className="w-full h-full"
      />
    </div>
  );
};

export default Visualizer;
