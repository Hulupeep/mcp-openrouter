# Contributing to MCP OpenRouter

Thank you for your interest in contributing! This document provides guidelines and instructions for contributing.

## Code of Conduct

- Be respectful and inclusive
- Welcome newcomers and help them learn
- Focus on constructive feedback
- Maintain a harassment-free environment

## How to Contribute

### Reporting Bugs

1. Check if the bug already exists in [Issues](https://github.com/YOUR_USERNAME/mcp-openrouter/issues)
2. Create a new issue with:
   - Clear, descriptive title
   - Steps to reproduce
   - Expected vs actual behavior
   - Environment details (Node version, OS, Claude Desktop version)
   - Error messages or logs

### Suggesting Features

1. Check [Discussions](https://github.com/YOUR_USERNAME/mcp-openrouter/discussions) for similar ideas
2. Create a new discussion describing:
   - The problem it solves
   - Proposed solution
   - Alternative approaches considered
   - Potential impact on existing functionality

### Pull Requests

1. **Fork and Clone**
   ```bash
   git clone https://github.com/YOUR_USERNAME/mcp-openrouter.git
   cd mcp-openrouter
   npm install
   ```

2. **Create a Branch**
   ```bash
   git checkout -b feature/your-feature-name
   # or
   git checkout -b fix/your-bug-fix
   ```

3. **Make Changes**
   - Write clear, readable code
   - Follow existing code style
   - Add tests for new functionality
   - Update documentation as needed

4. **Test**
   ```bash
   npm test
   node tests/integration.test.js
   ```

5. **Commit**
   ```bash
   git add .
   git commit -m "feat: add amazing feature"
   ```

   Use conventional commit messages:
   - `feat:` New feature
   - `fix:` Bug fix
   - `docs:` Documentation changes
   - `test:` Test additions or changes
   - `refactor:` Code refactoring
   - `perf:` Performance improvements
   - `chore:` Maintenance tasks

6. **Push and Create PR**
   ```bash
   git push origin feature/your-feature-name
   ```

   Then create a Pull Request on GitHub with:
   - Clear description of changes
   - Reference to related issues
   - Screenshots (if UI changes)
   - Test results

## Development Guidelines

### Code Style

- Use ESM (ES Modules) syntax
- 2-space indentation
- Descriptive variable and function names
- Comments for complex logic
- Error handling for all async operations

### Testing

- Write unit tests for new functions
- Add integration tests for new tools
- Ensure all tests pass before submitting PR
- Aim for high test coverage

### Documentation

- Update README for new features
- Add JSDoc comments for functions
- Include usage examples
- Update API reference as needed

## Project Structure

```
mcp-openrouter/
├── src/
│   └── index.js          # Main server implementation
├── tests/
│   ├── server.test.js    # Unit tests
│   └── integration.test.js # Integration tests
├── docs/                  # Additional documentation
├── package.json
├── README.md
├── LICENSE
└── CONTRIBUTING.md
```

## Review Process

1. Automated tests run on all PRs
2. Maintainer reviews code and provides feedback
3. Address review comments
4. Once approved, PR is merged

## Getting Help

- Open a [Discussion](https://github.com/YOUR_USERNAME/mcp-openrouter/discussions) for questions
- Join community channels (if available)
- Check existing issues and documentation

## Recognition

Contributors are recognized in:
- GitHub contributors page
- Release notes for significant contributions
- README acknowledgments

## License

By contributing, you agree that your contributions will be licensed under the MIT License.

Thank you for making MCP OpenRouter better! 🎉