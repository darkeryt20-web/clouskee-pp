import {Component, ErrorInfo, ReactNode} from 'react';

interface MediaLayerErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  resetKey?: string | null;
}

interface MediaLayerErrorBoundaryState {
  hasError: boolean;
}

/**
 * Local ErrorBoundary wrapping background media layers so codec, DOM, or
 * third-party media player exceptions never crash `/[username]`.
 */
export class MediaLayerErrorBoundary extends Component<
  MediaLayerErrorBoundaryProps,
  MediaLayerErrorBoundaryState
> {
  public state: MediaLayerErrorBoundaryState = {
    hasError: false,
  };

  public static getDerivedStateFromError(): MediaLayerErrorBoundaryState {
    return {hasError: true};
  }

  public componentDidUpdate(prevProps: MediaLayerErrorBoundaryProps) {
    if (
      this.state.hasError &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({hasError: false});
    }
  }

  public componentDidCatch(_error: Error, _errorInfo: ErrorInfo) {
    // Log a sanitized error code once without leaking stack traces or URLs
    try {
      console.error('[bg-media] MEDIA_LAYER_RENDER_ERROR');
    } catch {
      // Ignore locked console environments
    }
  }

  public render() {
    if (this.state.hasError) {
      return <>{this.props.fallback ?? null}</>;
    }
    return this.props.children;
  }
}

export default MediaLayerErrorBoundary;
