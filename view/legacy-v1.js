  window.encodeDrawing ??= JSON.stringify;
  window.emptyDrawing ??= () => ({ elements: [], files: {} });
  window.decodeDrawing ??= function (value) {
    const data = JSON.parse(value);
    if (data.type === 'excalidraw' && data.version === 2 && Array.isArray(data.elements)) {
      return data;
    }
    if (data.version !== 1 || !Array.isArray(data.lines)) throw Error('Invalid drawing');
    const elements = data.lines.map((line) => {
      if (
        !Array.isArray(line) ||
        !line.length ||
        !line.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))
      )
        throw Error('Invalid stroke');
      const [[x, y]] = line;
      let minX = x,
        maxX = x,
        minY = y,
        maxY = y;
      for (const [a, b] of line) {
        minX = Math.min(minX, a);
        maxX = Math.max(maxX, a);
        minY = Math.min(minY, b);
        maxY = Math.max(maxY, b);
      }
      return {
        width: maxX - minX,
        height: maxY - minY,
        type: 'freedraw',
        x,
        y,
        points: line.map(([a, b]) => [a - x, b - y]),
        pressures: [],
        simulatePressure: true,
        strokeColor: '#2453a4',
        strokeWidth: 2,
      };
    });
    return { elements, files: {} };
  };
