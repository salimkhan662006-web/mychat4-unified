import { Component } from "react";

// UX step 1: when a screen fails to draw, show a message with a Reload button instead of a blank page.
// React only offers this for class components.
export default class ErrorScreen extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash" role="alert">
        <div className="crash-card">
          <h1 className="crash-title">This page stopped working</h1>
          <p className="crash-text">
            Your saved chats are not affected. Reload to carry on. Text you had not sent yet may be lost.
          </p>
          <button type="button" className="crash-btn" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}
