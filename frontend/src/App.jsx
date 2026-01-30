import { useState, useEffect, useRef } from 'react'
import './App.css'

const API_BASE = 'http://localhost:8000/api'

function App() {
  const [environments, setEnvironments] = useState([])
  const [databases, setDatabases] = useState([])
  const [queries, setQueries] = useState([])
  const [activeUsers, setActiveUsers] = useState([])

  const [selectedEnv, setSelectedEnv] = useState('')
  const [selectedDatabase, setSelectedDatabase] = useState('')
  const [selectedConfig, setSelectedConfig] = useState(null)
  const [selectedQuery, setSelectedQuery] = useState('')

  const [terminalLogs, setTerminalLogs] = useState([])
  const [executionLogs, setExecutionLogs] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(false)

  const [isB2B, setIsB2B] = useState(false);
  const [isB2C, setIsB2C] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [isOpen, setIsOpen] = useState(false);

  const [isConnected, setIsConnected] = useState(false);

  // User management
  const [currentUser, setCurrentUser] = useState(localStorage.getItem('currentUser') || '')
  const [loginName, setLoginName] = useState('')
  const [showLogin, setShowLogin] = useState(!localStorage.getItem('currentUser'))

  // UI States
  const [usersPanelOpen, setUsersPanelOpen] = useState(true)

  // Add DB/Query modals
  const [showAddDB, setShowAddDB] = useState(false)
  const [showAddQuery, setShowAddQuery] = useState(false)
  const [newDB, setNewDB] = useState({ environment: '', database_name: '', host: '', username: '', password: '' })
  const [newQuery, setNewQuery] = useState({ database_name: '', query_name: '', query_text: '' })

  // 3D Canvas ref
  const canvasRef = useRef(null)

  // 3D Animation
  useEffect(() => {
    if (loading && canvasRef.current) {
      const canvas = canvasRef.current
      const ctx = canvas.getContext('2d')
      canvas.width = 100
      canvas.height = 100

      let rotation = 0
      const animate = () => {
        if (!loading) return

        ctx.clearRect(0, 0, 100, 100)
        ctx.save()
        ctx.translate(50, 50)
        ctx.rotate(rotation)

        // Draw 3D cube effect
        ctx.strokeStyle = '#667eea'
        ctx.lineWidth = 2

        // Front face
        ctx.strokeRect(-20, -20, 40, 40)

        // Back face (perspective)
        ctx.strokeRect(-15, -15, 30, 30)

        // Connect corners
        ctx.beginPath()
        ctx.moveTo(-20, -20)
        ctx.lineTo(-15, -15)
        ctx.moveTo(20, -20)
        ctx.lineTo(15, -15)
        ctx.moveTo(-20, 20)
        ctx.lineTo(-15, 15)
        ctx.moveTo(20, 20)
        ctx.lineTo(15, 15)
        ctx.stroke()

        ctx.restore()
        rotation += 0.03
        requestAnimationFrame(animate)
      }
      animate()
    }
  }, [loading])

  // Fetch data on mount
  useEffect(() => {
    if (currentUser) {
      fetchEnvironments()
      fetchStats()
      fetchExecutionLogs()
      fetchActiveUsers()

      // Heartbeat every 30 seconds
      const heartbeat = setInterval(() => {
        fetch(`${API_BASE}/heartbeat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_name: currentUser })
        })
        fetchActiveUsers()
      }, 30000)

      return () => clearInterval(heartbeat)
    }
  }, [currentUser])

  const handleLogin = async () => {
    if (!loginName.trim()) {
      alert('Please enter your name')
      return
    }

    try {
      const res = await fetch(`${API_BASE}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_name: loginName })
      })
      const data = await res.json()

      if (data.success) {
        setCurrentUser(loginName)
        localStorage.setItem('currentUser', loginName)
        setShowLogin(false)
        addTerminalLog('SUCCESS', `Welcome ${loginName}!`)
        fetchActiveUsers()
      }
    } catch (error) {
      alert('Login failed: ' + error.message)
    }
  }

  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE}/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_name: currentUser })
      })

      setCurrentUser('')
      localStorage.removeItem('currentUser')
      setShowLogin(true)
      addTerminalLog('INFO', 'Logged out successfully')
    } catch (error) {
      console.error('Logout failed:', error)
    }
  }

  const fetchActiveUsers = async () => {
    try {
      const res = await fetch(`${API_BASE}/active-users`)
      const data = await res.json()
      setActiveUsers(data.users)
    } catch (error) {
      console.error('Failed to fetch active users:', error)
    }
  }

  const fetchEnvironments = async () => {
    try {
      const res = await fetch(`${API_BASE}/environments`)
      const data = await res.json()
      setEnvironments(data.environments)
    } catch (error) {
      addTerminalLog('ERROR', `Failed to fetch environments: ${error.message}`)
    }
  }

  const fetchDatabases = async (env) => {
    try {
      const res = await fetch(`${API_BASE}/databases?environment=${env}`)
      const data = await res.json()
      setDatabases(data.databases)
    } catch (error) {
      addTerminalLog('ERROR', `Failed to fetch databases: ${error.message}`)
    }
  }

  const fetchQueries = async (dbName) => {
    try {
      const res = await fetch(`${API_BASE}/queries?database_name=${dbName}`)
      const data = await res.json()
      setQueries(data.queries)
    } catch (error) {
      addTerminalLog('ERROR', `Failed to fetch queries: ${error.message}`)
    }
  }

  const fetchConfigurationAndValidate = async () => {
    if (!selectedEnv || !selectedDatabase) {
      addTerminalLog('ERROR', 'Please select environment and database')
      return
    }

    try {
      setLoading(true)

      // Validate and get configuration
      const res = await fetch(`${API_BASE}/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          environment: selectedEnv,
          database_name: selectedDatabase
        })
      })
      const data = await res.json()

      if (data.valid) {
        addTerminalLog('SUCCESS', `✓ Configuration fetched and validated successfully`)
        addTerminalLog('INFO', `Environment: ${data.configuration.environment}`)
        addTerminalLog('INFO', `Database: ${data.configuration.database_name}`)
        addTerminalLog('INFO', `Host: ${data.configuration.host}`)
        addTerminalLog('INFO', `Username: ${data.configuration.username}`)
        setSelectedConfig(data.configuration)
        fetchQueries(data.configuration.database_name)
      } else {
        addTerminalLog('WARNING', '⚠ Configuration not found in database')
        setSelectedConfig(null)
      }
    } catch (error) {
      addTerminalLog('ERROR', `Failed to fetch configuration: ${error.message}`)
    } finally {
      setLoading(false)
    }
  }

  const executeAction = async (action) => {
    if (action === 'CONNECT') {
      // API / logic
      setIsConnected(true);
    }

    if (action === 'DISCONNECT') {
      // API / logic
      setIsConnected(false);
    }

    if (action === 'TEST') {
      // Test logic only
    }

    if (!selectedConfig) {
      addTerminalLog('ERROR', 'No configuration selected')
      return
    }

    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config_id: selectedConfig.id,
          action: action,
          details: `Executed ${action} on ${selectedConfig.database_name} in ${selectedConfig.environment}`,
          user_name: currentUser
        })
      })
      const data = await res.json()

      if (data.success) {
        addTerminalLog('SUCCESS', data.terminal_output)
        fetchExecutionLogs()
        fetchStats()
      }
    } catch (error) {
      addTerminalLog('ERROR', `Execution failed: ${error.message}`)
    } finally {
      setLoading(false)
    }
  }

  const executeQuery = async () => {
    if (!selectedQuery) {
      addTerminalLog('ERROR', 'No query selected')
      return
    }

    const query = queries.find(q => q.id === parseInt(selectedQuery))
    if (query) {
      addTerminalLog('INFO', `Executing: ${query.query_name}`)
      addTerminalLog('INFO', `Query: ${query.query_text}`)
      executeAction(`QUERY: ${query.query_name}`)
    }
  }

  const addDatabase = async () => {
    if (!newDB.environment || !newDB.database_name || !newDB.host || !newDB.username || !newDB.password) {
      alert('Please fill all fields')
      return
    }

    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/add-database`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newDB, added_by: currentUser })
      })
      const data = await res.json()

      if (data.success) {
        addTerminalLog('SUCCESS', `Database ${newDB.database_name} added successfully`)
        setShowAddDB(false)
        setNewDB({ environment: '', database_name: '', host: '', username: '', password: '' })
        fetchEnvironments()

        // If adding to current env, refresh databases
        if (newDB.environment === selectedEnv) {
          fetchDatabases(selectedEnv)
        }
      }
    } catch (error) {
      addTerminalLog('ERROR', `Failed to add database: ${error.message}`)
    } finally {
      setLoading(false)
    }
  }

  const addQuery = async () => {
    if (!newQuery.database_name || !newQuery.query_name || !newQuery.query_text) {
      alert('Please fill all fields')
      return
    }

    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/add-query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newQuery, created_by: currentUser })
      })
      const data = await res.json()

      if (data.success) {
        addTerminalLog('SUCCESS', `Query ${newQuery.query_name} added successfully`)
        setShowAddQuery(false)
        setNewQuery({ database_name: '', query_name: '', query_text: '' })
        if (selectedDatabase) fetchQueries(selectedDatabase)
      }
    } catch (error) {
      addTerminalLog('ERROR', `Failed to add query: ${error.message}`)
    } finally {
      setLoading(false)
    }
  }

  const fetchExecutionLogs = async () => {
    try {
      const res = await fetch(`${API_BASE}/logs?limit=10`)
      const data = await res.json()
      setExecutionLogs(data.logs)
    } catch (error) {
      console.error('Failed to fetch logs:', error)
    }
  }

  const fetchStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/stats`)
      const data = await res.json()
      setStats(data)
    } catch (error) {
      console.error('Failed to fetch stats:', error)
    }
  }

  const addTerminalLog = (type, message) => {
    const timestamp = new Date().toLocaleTimeString()
    setTerminalLogs(prev => [...prev, { type, message, timestamp }])
  }

  const handleEnvChange = (env) => {
    setSelectedEnv(env)
    setSelectedDatabase('')
    setDatabases([])
    setSelectedConfig(null)
    addTerminalLog('INFO', `Environment selected: ${env}`)
    fetchDatabases(env)
  }

  const handleDatabaseChange = (database) => {
    if (database === 'ADD_NEW') {
      setShowAddDB(true)
      setNewDB({ ...newDB, environment: selectedEnv })
      return
    }

    setSelectedDatabase(database)
    setSelectedConfig(null)
    addTerminalLog('INFO', `Database selected: ${database}`)
  }

  if (showLogin) {
    return (
      <div className="login-screen">
        <div className="login-box">
          <div className="login-icon">🔧</div>
          <h1>Configuration POC</h1>
          <p>Please enter your name to continue</p>
          <input
            type="text"
            placeholder="Enter your name"
            value={loginName}
            onChange={(e) => setLoginName(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleLogin()}
            autoFocus
          />
          <button onClick={handleLogin} className="login-btn">
            <span>Login</span>
            <span className="arrow">→</span>
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className={`app ${usersPanelOpen ? 'users-panel-open' : ''}`}>
      {/* Loading Overlay */}
      {loading && (
        <div className="loading-overlay">
          <canvas ref={canvasRef} className="loader-canvas"></canvas>
          <p>Processing...</p>
        </div>
      )}

      <header className="header">
        <div className="header-left">
          <div className="logo"><img
            src="/logo.png"
            alt="Logo"
            style={{ height: "2rem", width: "auto" }}
          /></div>
          <div>
            <h1>OneClick - DB Validation</h1>
            <p className="subtitle">By Saumyamani Bhardwaz</p>
          </div>
        </div>
        <div className="header-right">
          <div className="user-badge">
            <span className="user-icon">👤</span>
            <span className="user-name">{currentUser}</span>
          </div>
          <button onClick={handleLogout} className="btn-logout">
            <span>Logout</span>
            <span>🚪</span>
          </button>
        </div>
      </header>

      <div className='content-area'>

        {/* Compact Stats Panel */}
        {stats && (
          <aside className="stats-panel">
            <div className="stat-row primary">
              <span className="stat-emoji">🌐</span>
              <div>
                <div className="stat-title">Environments</div>
                <div className="stat-number">{stats.total_environments}</div>
                {selectedEnv && (
                  <div className="stat-sub">Selected: {selectedEnv}</div>
                )}
              </div>
            </div>

            <div className="stat-row success live">
              <span className="stat-emoji spin">⚙️</span>
              <div>
                <div className="stat-title">Executions</div>
                <div className="stat-number">{stats.total_executions}</div>
              </div>
            </div>

            {stats.user_executions?.slice(0, 3).map(user => (
              <div key={user.user} className="stat-row info">
                <span className="stat-emoji">👤</span>
                <div>
                  <div className="stat-title">{user.user}</div>
                  <div className="stat-number">{user.count}</div>
                </div>
              </div>
            ))}
          </aside>
        )}



        <div className="main-content">
          {/* Configuration Panel */}
          <div className="config-panel">
            <div className="panel-header">
              <h2>⚙️ Configuration Selection</h2>
            </div>

            <div className="form-container">
              {/* Customer Type Selector */}
              <div className="customer-type-box">
                <span className="customer-title">Customer Type</span>

                <div className="customer-tabs">
                  <div className='customer-panel'>
                    <button
                      className={`customer-tab ${isB2B ? 'active' : ''}`}
                      onClick={() => {
                        setIsB2B(true);
                        setIsB2C(false);
                      }}
                      type="button"
                    >
                      🏢 B2B
                    </button>

                    <button
                      className={`customer-tab ${isB2C ? 'active' : ''}`}
                      onClick={() => {
                        setIsB2C(true);
                        setIsB2B(false);
                      }}
                      type="button"
                    >
                      👥 B2C
                    </button>
                  </div>
                </div>

                <div className="customer-result">
                  {isB2B && !isB2C && 'B2B'}
                  {!isB2B && isB2C && 'B2C'}
                  {!isB2B && !isB2C && 'No Customer Type Selected'}
                </div>
              </div>

              <div className="dropdown-group">
                <label>
                  <span className="label-icon">🌐</span>
                  Environment
                </label>

                <div className="searchable-dropdown">
                  <input
                    type="text"
                    placeholder="Search environment..."
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setIsOpen(true);
                    }}
                    onFocus={() => setIsOpen(true)}
                    className="select-modern"
                    disabled={loading}
                  />

                  {isOpen && (
                    <div className="dropdown-options">
                      {[...environments]
                        .sort((a, b) => {
                          const numA = parseInt(a.match(/\d+/)?.[0] || 0, 10);
                          const numB = parseInt(b.match(/\d+/)?.[0] || 0, 10);
                          return numA - numB;
                        })
                        .filter(env =>
                          env.toLowerCase().includes(searchTerm.toLowerCase())
                        )
                        .map(env => (
                          <div
                            key={env}
                            className="dropdown-option"
                            onClick={() => {
                              handleEnvChange(env);
                              setSearchTerm(env);
                              setIsOpen(false);
                            }}
                          >
                            {env}
                          </div>
                        ))}

                      {/* No result */}
                      {environments.length > 0 &&
                        !environments.some(env =>
                          env.toLowerCase().includes(searchTerm.toLowerCase())
                        ) && (
                          <div className="dropdown-option disabled">
                            No results found
                          </div>
                        )}
                    </div>
                  )}
                </div>
              </div>

              {selectedEnv && (
                <div className="dropdown-group">
                  <label>
                    <span className="label-icon">💾</span>
                    Database
                  </label>
                  <select
                    value={selectedDatabase}
                    onChange={(e) => handleDatabaseChange(e.target.value)}
                    disabled={loading}
                    className="select-modern"
                  >
                    <option value="">Select Database</option>
                    {databases.map(db => (
                      <option key={db} value={db}>{db}</option>
                    ))}
                    <option value="ADD_NEW" style={{ borderTop: '2px solid #e2e8f0', marginTop: '5px', fontWeight: 'bold', color: '#48bb78' }}>
                      + Add New Database
                    </option>
                  </select>
                </div>
              )}
              {selectedDatabase && (<button
                onClick={fetchConfigurationAndValidate}
                disabled={loading || selectedDatabase === 'ADD_NEW'}
                className="btn btn-primary"
                style={{
                  maxWidth: "8rem",
                  height: "2.5rem",
                  padding: "0 0.5rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginTop: "2.5rem",
                  marginLeft: "1rem",
                  gap: "0.25rem"
                }}
              >
                <span>🔍</span>
                <span>Fetch</span>
              </button>)}

            </div>




            {selectedConfig && (
              <div className='lower-screen'>
                <div className="selected-config">
                  <div className="config-header">
                    <h3>✅ Selected Configuration</h3>
                    <span className="config-status">Active</span>
                  </div>

                  <div className="config-details">
                    <div className="config-item">
                      <span className="config-label">Environment</span>
                      <span className="config-value">{selectedConfig.environment}</span>
                    </div>
                    <div className="config-item">
                      <span className="config-label">Database</span>
                      <span className="config-value">{selectedConfig.database_name}</span>
                    </div>
                    <div className="config-item">
                      <span className="config-label">Host</span>
                      <span className="config-value">{selectedConfig.host}</span>
                    </div>
                    <div className="config-item">
                      <span className="config-label">Username</span>
                      <span className="config-value">{selectedConfig.username}</span>
                    </div>
                    <div className="config-item">
                      <span className="config-label">Password</span>
                      <span className="config-value password">••••••••</span>
                    </div>
                  </div>


                  <div className="action-buttons">
                    {/* CONNECT */}
                    <button
                      onClick={() => executeAction('CONNECT')}
                      className={`btn btn-action connect ${isConnected ? 'connected' : ''}`}
                      disabled={isConnected}
                    >
                      <span>🔗</span>
                      <span>{isConnected ? 'Connected' : 'Connect'}</span>
                    </button>

                    {/* TEST / DISCONNECT (mutually exclusive) */}
                    {!isConnected && (
                      <button
                        onClick={() => executeAction('TEST')}
                        className="btn btn-action test"
                      >
                        <span>✅</span>
                        <span>Test</span>
                      </button>
                    )}

                    {isConnected && (
                      <button
                        onClick={() => executeAction('DISCONNECT')}
                        className="btn btn-action disconnect"
                      >
                        <span>⛓️‍💥</span>
                        <span>Disconnect</span>
                      </button>
                    )}
                  </div>

                  {queries.length > 0 && (
                    <div className="query-section">
                      <label>
                        <span className="label-icon">📝</span>
                        Select Query
                      </label>
                      <select
                        value={selectedQuery}
                        onChange={(e) => setSelectedQuery(e.target.value)}
                        className="query-modern"
                      >
                        <option value="">Choose a query...</option>
                        {queries.map(q => (
                          <option key={q.id} value={q.id}>{q.query_name}</option>
                        ))}
                      </select>
                      <div className="query-info">
                        <button
                          onClick={executeQuery}
                          disabled={!selectedQuery}
                          className="btn btn-success"
                        >
                          <span>▶️</span>
                          <span>Execute Query</span>
                        </button>

                        <button
                          onClick={() => setShowAddQuery(true)}
                          className="btn btn-success"
                        >
                          <span>+</span>
                          <span>Add New Query</span>
                        </button>
                      </div>

                    </div>
                  )}

                </div>

                {/* Terminal Panel - Bottom */}
                <div className="terminal-panel-bottom">
                  <div className="terminal-header">
                    <div className="terminal-title">
                      <span>💻</span>
                      <span>Execution Output</span>
                    </div>
                    <button onClick={() => setTerminalLogs([])} className="btn-clear">
                      🗑️ Clear Output
                    </button>
                  </div>
                  <div className="terminal-content">
                    {terminalLogs.length === 0 ? (
                      <div className="terminal-empty">
                        <span className="terminal-empty-icon">⌛</span>
                        <p>Waiting for actions...</p>
                      </div>
                    ) : (
                      terminalLogs.map((log, idx) => (
                        <div key={idx} className={`terminal-line ${log.type.toLowerCase()}`}>
                          <span className="terminal-timestamp">[{log.timestamp}]</span>
                          <span className="terminal-type">[{log.type}]</span>
                          <span className="terminal-message">{log.message}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>


            )}
          </div>
        </div>

      </div>

      {/* Collapsible Users Panel - Right Side */}
      <div className={`users-sidebar ${usersPanelOpen ? 'open' : 'closed'}`}>
        <button
          className="users-toggle"
          onClick={() => setUsersPanelOpen(!usersPanelOpen)}
        >
          {usersPanelOpen ? '→' : '←'}
        </button>

        <div className="users-content">
          <h3>
            <span>👥</span>
            <span>Active Users</span>
            <span className="user-count">{activeUsers.length}</span>
          </h3>
          <div className="users-list">
            {activeUsers.length === 0 ? (
              <p className="no-users">No users online</p>
            ) : (
              activeUsers.map(user => (
                <div key={user.user_name} className="user-item">
                  <span className="user-status">🟢</span>
                  <div className="user-details">
                    <span className="user-name">{user.user_name}</span>
                    <span className="user-time">{new Date(user.login_time).toLocaleTimeString()}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>



      {/* Execution Logs */}
      {executionLogs.length > 0 && (
        <div className="logs-container">
          <h2>
            <span>📜</span>
            <span>Recent Execution Logs</span>
          </h2>
          <div className="logs-list">
            {executionLogs.map(log => (
              <div key={log.id} className="log-item">
                <div className="log-header">
                  <span className="log-action">{log.action}</span>
                  <span className="log-time">{new Date(log.timestamp).toLocaleString()}</span>
                </div>
                <div className="log-details">
                  {log.user_name && <span className="log-badge user">👤 {log.user_name}</span>}
                  {log.environment && <span className="log-badge env">🌐 {log.environment}</span>}
                  {log.database_name && <span className="log-badge db">💾 {log.database_name}</span>}
                </div>
                {log.details && <div className="log-message">{log.details}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Database Modal */}
      {/* {showAddDB && (
        <div className="modal" onClick={() => setShowAddDB(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>➕ Add New Database</h3>
              <button onClick={() => setShowAddDB(false)} className="modal-close">✕</button>
            </div>
            <div className="modal-body">
              <div className="input-group">
                <label>Environment</label>
                <input 
                  placeholder="e.g., VAPP31" 
                  value={newDB.environment} 
                  onChange={(e) => setNewDB({...newDB, environment: e.target.value})} 
                />
              </div>
              <div className="input-group">
                <label>Database Name</label>
                <input 
                  placeholder="e.g., NEW_DB" 
                  value={newDB.database_name} 
                  onChange={(e) => setNewDB({...newDB, database_name: e.target.value})} 
                />
              </div>
              <div className="input-group">
                <label>Host</label>
                <input 
                  placeholder="e.g., inlnqw6999" 
                  value={newDB.host} 
                  onChange={(e) => setNewDB({...newDB, host: e.target.value})} 
                />
              </div>
              <div className="input-group">
                <label>Username</label>
                <input 
                  placeholder="e.g., dbuser1" 
                  value={newDB.username} 
                  onChange={(e) => setNewDB({...newDB, username: e.target.value})} 
                />
              </div>
              <div className="input-group">
                <label>Password</label>
                <input 
                  type="password"
                  placeholder="••••••••" 
                  value={newDB.password} 
                  onChange={(e) => setNewDB({...newDB, password: e.target.value})} 
                />
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={addDatabase} className="btn btn-success">
                <span>✓</span>
                <span>Add Database</span>
              </button>
              <button onClick={() => setShowAddDB(false)} className="btn btn-secondary">
                <span>✕</span>
                <span>Cancel</span>
              </button>
            </div>
          </div>
        </div>
      )} */}

      {/* Add Database Side Panel */}
      {showAddDB && (
        <div className="sidepanel-overlay" onClick={() => setShowAddDB(false)}>
          <div
            className="sidepanel sidepanel-db"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sidepanel-header">
              <h3>➕ Add Database</h3>
              <button
                onClick={() => setShowAddDB(false)}
                className="sidepanel-close"
              >
                ✕
              </button>
            </div>

            <div className="sidepanel-body">
              <div className="input-group">
                <label>Environment</label>
                <input
                  placeholder="VAPP31"
                  value={newDB.environment}
                  onChange={(e) =>
                    setNewDB({ ...newDB, environment: e.target.value })
                  }
                />
              </div>

              <div className="input-group">
                <label>Database Name</label>
                <input
                  placeholder="NEW_DB"
                  value={newDB.database_name}
                  onChange={(e) =>
                    setNewDB({ ...newDB, database_name: e.target.value })
                  }
                />
              </div>

              <div className="input-group">
                <label>Host</label>
                <input
                  placeholder="inlnqw6999"
                  value={newDB.host}
                  onChange={(e) =>
                    setNewDB({ ...newDB, host: e.target.value })
                  }
                />
              </div>

              <div className="input-group">
                <label>Username</label>
                <input
                  placeholder="dbuser1"
                  value={newDB.username}
                  onChange={(e) =>
                    setNewDB({ ...newDB, username: e.target.value })
                  }
                />
              </div>

              <div className="input-group">
                <label>Password</label>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={newDB.password}
                  onChange={(e) =>
                    setNewDB({ ...newDB, password: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="sidepanel-footer">
              <button onClick={addDatabase} className="btn btn-success">
                ✓ Add
              </button>
              <button
                onClick={() => setShowAddDB(false)}
                className="btn btn-secondary"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Add Query Modal */}
      {showAddQuery && (
        <div className="modal" onClick={() => setShowAddQuery(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>➕ Add New Query</h3>
              <button onClick={() => setShowAddQuery(false)} className="modal-close">✕</button>
            </div>
            <div className="modal-body">
              <div className="input-group">
                <label>Database Name</label>
                <input
                  placeholder="e.g., ENS"
                  value={newQuery.database_name}
                  onChange={(e) => setNewQuery({ ...newQuery, database_name: e.target.value })}
                />
              </div>
              <div className="input-group">
                <label>Query Name</label>
                <input
                  placeholder="e.g., Get All Records"
                  value={newQuery.query_name}
                  onChange={(e) => setNewQuery({ ...newQuery, query_name: e.target.value })}
                />
              </div>
              <div className="input-group">
                <label>SQL Query</label>
                <textarea
                  placeholder="SELECT * FROM table_name"
                  value={newQuery.query_text}
                  onChange={(e) => setNewQuery({ ...newQuery, query_text: e.target.value })}
                  rows="5"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={addQuery} className="btn btn-success">
                <span>✓</span>
                <span>Add Query</span>
              </button>
              <button onClick={() => setShowAddQuery(false)} className="btn btn-secondary">
                <span>✕</span>
                <span>Cancel</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App


// import { useState, useEffect } from 'react'
// import './App.css'

// const API_BASE = 'http://localhost:8000/api'

// function App() {
//   const [environments, setEnvironments] = useState([])
//   const [databases, setDatabases] = useState([])
//   const [configurations, setConfigurations] = useState([])
//   const [queries, setQueries] = useState([])
//   const [activeUsers, setActiveUsers] = useState([])
  
//   const [selectedEnv, setSelectedEnv] = useState('')
//   const [selectedDatabase, setSelectedDatabase] = useState('')
//   const [selectedConfig, setSelectedConfig] = useState(null)
//   const [selectedQuery, setSelectedQuery] = useState('')
  
//   const [terminalLogs, setTerminalLogs] = useState([])
//   const [executionLogs, setExecutionLogs] = useState([])
//   const [stats, setStats] = useState(null)
//   const [loading, setLoading] = useState(false)
  
//   // User management
//   const [currentUser, setCurrentUser] = useState(localStorage.getItem('currentUser') || '')
//   const [loginName, setLoginName] = useState('')
//   const [showLogin, setShowLogin] = useState(!localStorage.getItem('currentUser'))
  
//   // Add DB/Query modals
//   const [showAddDB, setShowAddDB] = useState(false)
//   const [showAddQuery, setShowAddQuery] = useState(false)
//   const [newDB, setNewDB] = useState({ environment: '', database_name: '', host: '', username: '', password: '' })
//   const [newQuery, setNewQuery] = useState({ database_name: '', query_name: '', query_text: '' })

//   // Fetch data on mount
//   useEffect(() => {
//     if (currentUser) {
//       fetchEnvironments()
//       fetchStats()
//       fetchExecutionLogs()
//       fetchActiveUsers()
      
//       // Heartbeat every 30 seconds
//       const heartbeat = setInterval(() => {
//         fetch(`${API_BASE}/heartbeat`, {
//           method: 'POST',
//           headers: { 'Content-Type': 'application/json' },
//           body: JSON.stringify({ user_name: currentUser })
//         })
//       }, 30000)
      
//       return () => clearInterval(heartbeat)
//     }
//   }, [currentUser])

//   const handleLogin = async () => {
//     if (!loginName.trim()) {
//       alert('Please enter your name')
//       return
//     }
    
//     try {
//       const res = await fetch(`${API_BASE}/login`, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({ user_name: loginName })
//       })
//       const data = await res.json()
      
//       if (data.success) {
//         setCurrentUser(loginName)
//         localStorage.setItem('currentUser', loginName)
//         setShowLogin(false)
//         addTerminalLog('SUCCESS', `Welcome ${loginName}!`)
//         fetchActiveUsers()
//       }
//     } catch (error) {
//       alert('Login failed: ' + error.message)
//     }
//   }

//   const handleLogout = async () => {
//     try {
//       await fetch(`${API_BASE}/logout`, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({ user_name: currentUser })
//       })
      
//       setCurrentUser('')
//       localStorage.removeItem('currentUser')
//       setShowLogin(true)
//       addTerminalLog('INFO', 'Logged out successfully')
//     } catch (error) {
//       console.error('Logout failed:', error)
//     }
//   }

//   const fetchActiveUsers = async () => {
//     try {
//       const res = await fetch(`${API_BASE}/active-users`)
//       const data = await res.json()
//       setActiveUsers(data.users)
//     } catch (error) {
//       console.error('Failed to fetch active users:', error)
//     }
//   }

//   const fetchEnvironments = async () => {
//     try {
//       const res = await fetch(`${API_BASE}/environments`)
//       const data = await res.json()
//       setEnvironments(data.environments)
//     } catch (error) {
//       addTerminalLog('ERROR', `Failed to fetch environments: ${error.message}`)
//     }
//   }

//   const fetchDatabases = async (env) => {
//     try {
//       const res = await fetch(`${API_BASE}/databases?environment=${env}`)
//       const data = await res.json()
//       setDatabases(data.databases)
//       setConfigurations([])
//     } catch (error) {
//       addTerminalLog('ERROR', `Failed to fetch databases: ${error.message}`)
//     }
//   }

//   const fetchQueries = async (dbName) => {
//     try {
//       const res = await fetch(`${API_BASE}/queries?database_name=${dbName}`)
//       const data = await res.json()
//       setQueries(data.queries)
//     } catch (error) {
//       addTerminalLog('ERROR', `Failed to fetch queries: ${error.message}`)
//     }
//   }

//   const fetchConfigurations = async () => {
//     try {
//       setLoading(true)
//       let url = `${API_BASE}/configurations?`
//       if (selectedEnv) url += `environment=${selectedEnv}&`
//       if (selectedDatabase) url += `database_name=${selectedDatabase}`
      
//       const res = await fetch(url)
//       const data = await res.json()
//       setConfigurations(data.configurations)
//       addTerminalLog('INFO', `Fetched ${data.count} configurations`)
//     } catch (error) {
//       addTerminalLog('ERROR', `Failed to fetch configurations: ${error.message}`)
//     } finally {
//       setLoading(false)
//     }
//   }

//   const validateConfiguration = async () => {
//     try {
//       setLoading(true)
//       const res = await fetch(`${API_BASE}/validate`, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({
//           environment: selectedEnv,
//           database_name: selectedDatabase
//         })
//       })
//       const data = await res.json()
      
//       if (data.valid) {
//         addTerminalLog('SUCCESS', `✓ Configuration validated successfully`)
//         addTerminalLog('INFO', `Database: ${data.configuration.database_name}`)
//         addTerminalLog('INFO', `Host: ${data.configuration.host}`)
//         addTerminalLog('INFO', `Username: ${data.configuration.username}`)
//         setSelectedConfig(data.configuration)
//         fetchQueries(data.configuration.database_name)
//       } else {
//         addTerminalLog('WARNING', '⚠ Configuration not found in database')
//       }
//     } catch (error) {
//       addTerminalLog('ERROR', `Validation failed: ${error.message}`)
//     } finally {
//       setLoading(false)
//     }
//   }

//   const executeAction = async (action) => {
//     if (!selectedConfig) {
//       addTerminalLog('ERROR', 'No configuration selected')
//       return
//     }

//     try {
//       setLoading(true)
//       const res = await fetch(`${API_BASE}/execute`, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({
//           config_id: selectedConfig.id,
//           action: action,
//           details: `Executed ${action} on ${selectedConfig.database_name} in ${selectedConfig.environment}`,
//           user_name: currentUser
//         })
//       })
//       const data = await res.json()
      
//       if (data.success) {
//         addTerminalLog('SUCCESS', data.terminal_output)
//         fetchExecutionLogs()
//         fetchStats()
//       }
//     } catch (error) {
//       addTerminalLog('ERROR', `Execution failed: ${error.message}`)
//     } finally {
//       setLoading(false)
//     }
//   }

//   const executeQuery = async () => {
//     if (!selectedQuery) {
//       addTerminalLog('ERROR', 'No query selected')
//       return
//     }
    
//     const query = queries.find(q => q.id === parseInt(selectedQuery))
//     if (query) {
//       addTerminalLog('INFO', `Executing: ${query.query_name}`)
//       addTerminalLog('INFO', `Query: ${query.query_text}`)
//       executeAction(`QUERY: ${query.query_name}`)
//     }
//   }

//   const addDatabase = async () => {
//     if (!newDB.environment || !newDB.database_name || !newDB.host || !newDB.username || !newDB.password) {
//       alert('Please fill all fields')
//       return
//     }
    
//     try {
//       const res = await fetch(`${API_BASE}/add-database`, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({ ...newDB, added_by: currentUser })
//       })
//       const data = await res.json()
      
//       if (data.success) {
//         addTerminalLog('SUCCESS', `Database ${newDB.database_name} added successfully`)
//         setShowAddDB(false)
//         setNewDB({ environment: '', database_name: '', host: '', username: '', password: '' })
//         fetchEnvironments()
//       }
//     } catch (error) {
//       addTerminalLog('ERROR', `Failed to add database: ${error.message}`)
//     }
//   }

//   const addQuery = async () => {
//     if (!newQuery.database_name || !newQuery.query_name || !newQuery.query_text) {
//       alert('Please fill all fields')
//       return
//     }
    
//     try {
//       const res = await fetch(`${API_BASE}/add-query`, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({ ...newQuery, created_by: currentUser })
//       })
//       const data = await res.json()
      
//       if (data.success) {
//         addTerminalLog('SUCCESS', `Query ${newQuery.query_name} added successfully`)
//         setShowAddQuery(false)
//         setNewQuery({ database_name: '', query_name: '', query_text: '' })
//         if (selectedDatabase) fetchQueries(selectedDatabase)
//       }
//     } catch (error) {
//       addTerminalLog('ERROR', `Failed to add query: ${error.message}`)
//     }
//   }

//   const fetchExecutionLogs = async () => {
//     try {
//       const res = await fetch(`${API_BASE}/logs?limit=10`)
//       const data = await res.json()
//       setExecutionLogs(data.logs)
//     } catch (error) {
//       console.error('Failed to fetch logs:', error)
//     }
//   }

//   const fetchStats = async () => {
//     try {
//       const res = await fetch(`${API_BASE}/stats`)
//       const data = await res.json()
//       setStats(data)
//     } catch (error) {
//       console.error('Failed to fetch stats:', error)
//     }
//   }

//   const addTerminalLog = (type, message) => {
//     const timestamp = new Date().toLocaleTimeString()
//     setTerminalLogs(prev => [...prev, { type, message, timestamp }])
//   }

//   const handleEnvChange = (env) => {
//     setSelectedEnv(env)
//     setSelectedDatabase('')
//     setDatabases([])
//     setConfigurations([])
//     setSelectedConfig(null)
//     addTerminalLog('INFO', `Environment selected: ${env}`)
//     fetchDatabases(env)
//   }

//   const handleDatabaseChange = (database) => {
//     setSelectedDatabase(database)
//     setConfigurations([])
//     setSelectedConfig(null)
//     addTerminalLog('INFO', `Database selected: ${database}`)
//   }

//   if (showLogin) {
//     return (
//       <div className="login-screen">
//         <div className="login-box">
//           <h1>🔧 Configuration POC</h1>
//           <p>Please enter your name to continue</p>
//           <input
//             type="text"
//             placeholder="Enter your name"
//             value={loginName}
//             onChange={(e) => setLoginName(e.target.value)}
//             onKeyPress={(e) => e.key === 'Enter' && handleLogin()}
//           />
//           <button onClick={handleLogin}>Login</button>
//         </div>
//       </div>
//     )
//   }

//   return (
//     <div className="app">
//       <header className="header">
//         <div>
//           <h1>🔧 Configuration POC Dashboard</h1>
//           <p className="subtitle">Database Configuration Management</p>
//         </div>
//         <div className="user-info">
//           <span>Welcome, <strong>{currentUser}</strong></span>
//           <button onClick={handleLogout} className="btn-logout">Logout</button>
//         </div>
//       </header>

//       {/* Stats Bar */}
//       {stats && (
//         <div className="stats-bar">
//           <div className="stat-card">
//             <span className="stat-label">Environments</span>
//             <span className="stat-value">{stats.total_environments}</span>
//           </div>
//           <div className="stat-card">
//             <span className="stat-label">Total Executions</span>
//             <span className="stat-value">{stats.total_executions}</span>
//           </div>
//           {stats.user_executions && stats.user_executions.map(user => (
//             <div key={user.user} className="stat-card">
//               <span className="stat-label">{user.user}</span>
//               <span className="stat-value">{user.count}</span>
//             </div>
//           ))}
//         </div>
//       )}

//       <div className="main-container">
//         {/* Configuration Panel */}
//         <div className="config-panel">
//           <h2>⚙️ Configuration Selection</h2>
          
//           <div className="dropdown-group">
//             <label>Environment (VAPP)</label>
//             <select 
//               value={selectedEnv} 
//               onChange={(e) => handleEnvChange(e.target.value)}
//               disabled={loading}
//             >
//               <option value="">Select Environment</option>
//               {environments.map(env => (
//                 <option key={env} value={env}>{env}</option>
//               ))}
//             </select>
//           </div>

//           {selectedEnv && (
//             <div className="dropdown-group">
//               <label>Database</label>
//               <select 
//                 value={selectedDatabase} 
//                 onChange={(e) => handleDatabaseChange(e.target.value)}
//                 disabled={loading}
//               >
//                 <option value="">Select Database</option>
//                 {databases.map(db => (
//                   <option key={db} value={db}>{db}</option>
//                 ))}
//               </select>
//             </div>
//           )}

//           <div className="button-group">
//             <button 
//               onClick={fetchConfigurations} 
//               disabled={!selectedEnv || loading}
//               className="btn btn-primary"
//             >
//               🔍 Fetch Configurations
//             </button>
//             <button 
//               onClick={validateConfiguration} 
//               disabled={!selectedDatabase || loading}
//               className="btn btn-success"
//             >
//               ✓ Validate & Connect
//             </button>
//           </div>

//           {selectedConfig && (
//             <div className="selected-config">
//               <h3>Selected Configuration</h3>
//               <div className="config-details">
//                 <p><strong>Environment:</strong> {selectedConfig.environment}</p>
//                 <p><strong>Database:</strong> {selectedConfig.database_name}</p>
//                 <p><strong>Host:</strong> {selectedConfig.host}</p>
//                 <p><strong>Username:</strong> {selectedConfig.username}</p>
//                 <p><strong>Password:</strong> {selectedConfig.password}</p>
//               </div>

//               {queries.length > 0 && (
//                 <div className="query-section">
//                   <label>Select Query</label>
//                   <select value={selectedQuery} onChange={(e) => setSelectedQuery(e.target.value)}>
//                     <option value="">Choose a query...</option>
//                     {queries.map(q => (
//                       <option key={q.id} value={q.id}>{q.query_name}</option>
//                     ))}
//                   </select>
//                   <button onClick={executeQuery} disabled={!selectedQuery} className="btn btn-action">
//                     ▶️ Execute Query
//                   </button>
//                 </div>
//               )}
              
//               <div className="action-buttons">
//                 <button onClick={() => executeAction('CONNECT')} className="btn btn-action">🔗 Connect</button>
//                 <button onClick={() => executeAction('TEST')} className="btn btn-action">✅ Test</button>
//                 <button onClick={() => executeAction('DISCONNECT')} className="btn btn-action">❌ Disconnect</button>
//               </div>

//               <div className="add-buttons">
//                 <button onClick={() => setShowAddQuery(true)} className="btn btn-add">+ Add Query</button>
//               </div>
//             </div>
//           )}

//           <div className="admin-section">
//             <button onClick={() => setShowAddDB(true)} className="btn btn-admin">+ Add Database</button>
//           </div>
//         </div>

//         {/* Active Users Panel */}
//         <div className="users-panel">
//           <h3>👥 Logged In Users</h3>
//           <div className="users-list">
//             {activeUsers.length === 0 ? (
//               <p className="no-users">No users online</p>
//             ) : (
//               activeUsers.map(user => (
//                 <div key={user.user_name} className="user-item">
//                   <span className="user-status">🟢</span>
//                   <span className="user-name">{user.user_name}</span>
//                 </div>
//               ))
//             )}
//           </div>
//         </div>
//       </div>

//       {/* Configuration Table */}
//       {configurations.length > 0 && (
//         <div className="config-table-container">
//           <h2>📊 Configurations</h2>
//           <div className="table-wrapper">
//             <table className="config-table">
//               <thead>
//                 <tr>
//                   <th>ID</th>
//                   <th>Environment</th>
//                   <th>Database</th>
//                   <th>Host</th>
//                   <th>Username</th>
//                   <th>Actions</th>
//                 </tr>
//               </thead>
//               <tbody>
//                 {configurations.map(config => (
//                   <tr key={config.id}>
//                     <td>{config.id}</td>
//                     <td><span className="env-badge">{config.environment}</span></td>
//                     <td>{config.database_name}</td>
//                     <td>{config.host}</td>
//                     <td>{config.username}</td>
//                     <td>
//                       <button 
//                         onClick={() => setSelectedConfig(config)}
//                         className="btn-select"
//                       >
//                         Select
//                       </button>
//                     </td>
//                   </tr>
//                 ))}
//               </tbody>
//             </table>
//           </div>
//         </div>
//       )}

//       {/* Terminal Panel - Now at Bottom */}
//       <div className="terminal-panel-bottom">
//         <div className="terminal-header">
//           <span>💻 Terminal Output</span>
//           <button onClick={() => setTerminalLogs([])} className="btn-clear">Clear</button>
//         </div>
//         <div className="terminal-content">
//           {terminalLogs.length === 0 ? (
//             <div className="terminal-empty">Waiting for actions...</div>
//           ) : (
//             terminalLogs.map((log, idx) => (
//               <div key={idx} className={`terminal-line ${log.type.toLowerCase()}`}>
//                 <span className="terminal-timestamp">[{log.timestamp}]</span>
//                 <span className="terminal-type">[{log.type}]</span>
//                 <span className="terminal-message">{log.message}</span>
//               </div>
//             ))
//           )}
//         </div>
//       </div>

//       {/* Execution Logs */}
//       {executionLogs.length > 0 && (
//         <div className="logs-container">
//           <h2>📜 Recent Execution Logs</h2>
//           <div className="logs-list">
//             {executionLogs.map(log => (
//               <div key={log.id} className="log-item">
//                 <div className="log-header">
//                   <span className="log-action">{log.action}</span>
//                   <span className="log-time">{new Date(log.timestamp).toLocaleString()}</span>
//                 </div>
//                 <div className="log-details">
//                   {log.user_name && <span>User: {log.user_name}</span>}
//                   {log.environment && <span>Env: {log.environment}</span>}
//                   {log.database_name && <span>DB: {log.database_name}</span>}
//                 </div>
//                 {log.details && <div className="log-message">{log.details}</div>}
//               </div>
//             ))}
//           </div>
//         </div>
//       )}

//       {/* Add Database Modal */}
//       {showAddDB && (
//         <div className="modal">
//           <div className="modal-content">
//             <h3>Add New Database</h3>
//             <input placeholder="Environment (e.g., VAPP31)" value={newDB.environment} onChange={(e) => setNewDB({...newDB, environment: e.target.value})} />
//             <input placeholder="Database Name" value={newDB.database_name} onChange={(e) => setNewDB({...newDB, database_name: e.target.value})} />
//             <input placeholder="Host" value={newDB.host} onChange={(e) => setNewDB({...newDB, host: e.target.value})} />
//             <input placeholder="Username" value={newDB.username} onChange={(e) => setNewDB({...newDB, username: e.target.value})} />
//             <input placeholder="Password" value={newDB.password} onChange={(e) => setNewDB({...newDB, password: e.target.value})} />
//             <div className="modal-buttons">
//               <button onClick={addDatabase} className="btn btn-success">Add</button>
//               <button onClick={() => setShowAddDB(false)} className="btn btn-secondary">Cancel</button>
//             </div>
//           </div>
//         </div>
//       )}

//       {/* Add Query Modal */}
//       {showAddQuery && (
//         <div className="modal">
//           <div className="modal-content">
//             <h3>Add New Query</h3>
//             <input placeholder="Database Name" value={newQuery.database_name} onChange={(e) => setNewQuery({...newQuery, database_name: e.target.value})} />
//             <input placeholder="Query Name" value={newQuery.query_name} onChange={(e) => setNewQuery({...newQuery, query_name: e.target.value})} />
//             <textarea placeholder="SQL Query" value={newQuery.query_text} onChange={(e) => setNewQuery({...newQuery, query_text: e.target.value})} rows="4" />
//             <div className="modal-buttons">
//               <button onClick={addQuery} className="btn btn-success">Add</button>
//               <button onClick={() => setShowAddQuery(false)} className="btn btn-secondary">Cancel</button>
//             </div>
//           </div>
//         </div>
//       )}
//     </div>
//   )
// }

// export default App


// // import { useState, useEffect } from 'react'
// // import './App.css'

// // const API_BASE = 'http://localhost:8000/api'

// // function App() {
// // const [environments, setEnvironments] = useState([])
// //   const [databases, setDatabases] = useState([])
// //   const [configurations, setConfigurations] = useState([])
  
// //   const [selectedEnv, setSelectedEnv] = useState('')
// //   const [selectedDatabase, setSelectedDatabase] = useState('')
// //   const [selectedConfig, setSelectedConfig] = useState(null)

// //   const [productGroups, setProductGroups] = useState([])
// //   const [products, setProducts] = useState([])
  
// //   const [selectedGroup, setSelectedGroup] = useState('')
// //   const [selectedProduct, setSelectedProduct] = useState('')
  
// //   const [terminalLogs, setTerminalLogs] = useState([])
// //   const [executionLogs, setExecutionLogs] = useState([])
// //   const [stats, setStats] = useState(null)
// //   const [loading, setLoading] = useState(false)

// //   // Fetch environments on mount
// //   useEffect(() => {
// //     fetchEnvironments()
// //     fetchStats()
// //     fetchExecutionLogs()
// //   }, [])

// //   const fetchEnvironments = async () => {
// //     try {
// //       const res = await fetch(`${API_BASE}/environments`)
// //       const data = await res.json()
// //       setEnvironments(data.environments)
// //     } catch (error) {
// //       addTerminalLog('ERROR', `Failed to fetch environments: ${error.message}`)
// //     }
// //   }

// //   const fetchDatabases = async (env) => {
// //     try {
// //       const res = await fetch(`${API_BASE}/databases?environment=${env}`)
// //       const data = await res.json()
// //       setDatabases(data.databases)
// //       setConfigurations([])
// //     } catch (error) {
// //       addTerminalLog('ERROR', `Failed to fetch databases: ${error.message}`)
// //     }
// //   }

// //   const fetchProducts = async (env, group) => {
// //     try {
// //       const res = await fetch(`${API_BASE}/products?environment=${env}&product_group=${group}`)
// //       const data = await res.json()
// //       setProducts(data.products)
// //       setConfigurations([])
// //     } catch (error) {
// //       addTerminalLog('ERROR', `Failed to fetch products: ${error.message}`)
// //     }
// //   }

// //   const fetchConfigurations = async () => {
// //     try {
// //       setLoading(true)
// //       let url = `${API_BASE}/configurations?`
// //       if (selectedEnv) url += `environment=${selectedEnv}&`
// //       if (selectedDatabase) url += `database_name=${selectedDatabase}`
      
// //       const res = await fetch(url)
// //       const data = await res.json()
// //       setConfigurations(data.configurations)
// //       addTerminalLog('INFO', `Fetched ${data.count} configurations`)
// //     } catch (error) {
// //       addTerminalLog('ERROR', `Failed to fetch configurations: ${error.message}`)
// //     } finally {
// //       setLoading(false)
// //     }
// //   }

// //   const validateConfiguration = async () => {
// //     try {
// //       setLoading(true)
// //       const res = await fetch(`${API_BASE}/validate`, {
// //         method: 'POST',
// //         headers: { 'Content-Type': 'application/json' },
// //         body: JSON.stringify({
// //           environment: selectedEnv,
// //           database_name: selectedDatabase
// //         })
// //       })
// //       const data = await res.json()
      
// //       if (data.valid) {
// //         addTerminalLog('SUCCESS', `✓ Configuration validated successfully`)
// //         addTerminalLog('INFO', `Database: ${data.configuration.database_name}`)
// //         addTerminalLog('INFO', `Host: ${data.configuration.host}`)
// //         addTerminalLog('INFO', `Username: ${data.configuration.username}`)
// //         addTerminalLog('INFO', `Password: ${data.configuration.password}`)
// //         setSelectedConfig(data.configuration)
// //       } else {
// //         addTerminalLog('WARNING', '⚠ Configuration not found in database')
// //       }
// //     } catch (error) {
// //       addTerminalLog('ERROR', `Validation failed: ${error.message}`)
// //     } finally {
// //       setLoading(false)
// //     }
// //   }

// //   const executeAction = async (action) => {
// //     if (!selectedConfig) {
// //       addTerminalLog('ERROR', 'No configuration selected')
// //       return
// //     }

// //     try {
// //       setLoading(true)
// //       const res = await fetch(`${API_BASE}/execute`, {
// //         method: 'POST',
// //         headers: { 'Content-Type': 'application/json' },
// //         body: JSON.stringify({
// //           config_id: selectedConfig.id,
// //           action: action,
// //           details: `Executed ${action} on ${selectedConfig.database_name} in ${selectedConfig.environment}`
// //         })
// //       })
// //       const data = await res.json()
      
// //       if (data.success) {
// //         addTerminalLog('SUCCESS', data.terminal_output)
// //         fetchExecutionLogs()
// //         fetchStats()
// //       }
// //     } catch (error) {
// //       addTerminalLog('ERROR', `Execution failed: ${error.message}`)
// //     } finally {
// //       setLoading(false)
// //     }
// //   }

// //   const fetchExecutionLogs = async () => {
// //     try {
// //       const res = await fetch(`${API_BASE}/logs?limit=10`)
// //       const data = await res.json()
// //       setExecutionLogs(data.logs)
// //     } catch (error) {
// //       console.error('Failed to fetch logs:', error)
// //     }
// //   }

// //   const fetchStats = async () => {
// //     try {
// //       const res = await fetch(`${API_BASE}/stats`)
// //       const data = await res.json()
// //       setStats(data)
// //     } catch (error) {
// //       console.error('Failed to fetch stats:', error)
// //     }
// //   }

// //   const addTerminalLog = (type, message) => {
// //     const timestamp = new Date().toLocaleTimeString()
// //     setTerminalLogs(prev => [...prev, { type, message, timestamp }])
// //   }

// //   const handleEnvChange = (env) => {
// //     setSelectedEnv(env)
// //     setSelectedDatabase('')
// //     setDatabases([])
// //     setConfigurations([])
// //     setSelectedConfig(null)
// //     addTerminalLog('INFO', `Environment selected: ${env}`)
// //     fetchDatabases(env)
// //   }

// //   const handleDatabaseChange = (database) => {
// //     setSelectedDatabase(database)
// //     setConfigurations([])
// //     setSelectedConfig(null)
// //     addTerminalLog('INFO', `Database selected: ${database}`)
// //   }

// //   const handleProductChange = (product) => {
// //     setSelectedProduct(product)
// //     setConfigurations([])
// //     setSelectedConfig(null)
// //     addTerminalLog('INFO', `Product selected: ${product}`)
// //   }

// //   return (
// //     <div className="app">
// //       <header className="header">
// //         {/* <img src="./logo.png" alt="3UK Logo" /> */}
// //         <h1>OneClick</h1>
// //         <p className="subtitle">by Saumyamani Bhardwaz</p>
// //       </header>

// //       {/* Stats Bar */}
// //       {stats && (
// //         <div className="stats-bar">
// //           <div className="stat-card">
// //             <span className="stat-label">Total Configs</span>
// //             <span className="stat-value">{stats.total_configurations}</span>
// //           </div>
// //           <div className="stat-card">
// //             <span className="stat-label">Environments</span>
// //             <span className="stat-value">{stats.total_environments}</span>
// //           </div>
// //           <div className="stat-card">
// //             <span className="stat-label">Total Executions</span>
// //             <span className="stat-value">{stats.total_executions}</span>
// //           </div>
// //         </div>
// //       )}

// //       <div className="main-container">
// //         {/* Configuration Panel */}
// //         <div className="config-panel">
// //           <h2>Environment Selection</h2>
          
// // <div className="dropdown-group">
// //             <label>Environment (VAPP)</label>
// //             <select 
// //               value={selectedEnv} 
// //               onChange={(e) => handleEnvChange(e.target.value)}
// //               disabled={loading}
// //             >
// //               <option value="">Select Environment</option>
// //               {environments.map(env => (
// //                 <option key={env} value={env}>{env}</option>
// //               ))}
// //             </select>
// //           </div>

// //           {selectedEnv && (
// //             <div className="dropdown-group">
// //               <label>Database</label>
// //               <select 
// //                 value={selectedDatabase} 
// //                 onChange={(e) => handleDatabaseChange(e.target.value)}
// //                 disabled={loading}
// //               >
// //                 <option value="">Select Database</option>
// //                 {databases.map(db => (
// //                   <option key={db} value={db}>{db}</option>
// //                 ))}
// //               </select>
// //             </div>
// //           )}

// //           <div className="button-group">
// //             <button 
// //               onClick={fetchConfigurations} 
// //               disabled={!selectedEnv || loading}
// //               className="btn btn-primary"
// //             >
// //               🔍 Fetch Configurations
// //             </button>
// //             <button 
// //               onClick={validateConfiguration} 
// //               disabled={!selectedDatabase || loading}
// //               className="btn btn-success"
// //             >
// //               ✓ Validate & Connect
// //             </button>
// //           </div>

// //           {selectedConfig && (
// //             <div className="selected-config">
// //               <h3>Selected Configuration</h3>
// //               <div className="config-details">
// //                 <p><strong>ID:</strong> {selectedConfig.id}</p>
// //                 <p><strong>Environment:</strong> {selectedConfig.environment}</p>
// //                 <p><strong>Database:</strong> {selectedConfig.database_name}</p>
// //                 <p><strong>Host:</strong> {selectedConfig.host}</p>
// //                 <p><strong>Username:</strong> {selectedConfig.username}</p>
// //                 <p><strong>Password:</strong> {selectedConfig.password}</p>
// //               </div>
              
// //               <div className="action-buttons">
// //                 <button onClick={() => executeAction('CONNECT')} className="btn btn-action">Connect</button>
// //                 <button onClick={() => executeAction('TEST')} className="btn btn-action">Test Connection</button>
// //                 <button onClick={() => executeAction('QUERY')} className="btn btn-action">Run Query</button>
// //                 <button onClick={() => executeAction('DISCONNECT')} className="btn btn-action">Disconnect</button>
// //               </div>
// //             </div>
// //           )}
// //         </div>

// //         {/* Terminal Panel */}
// //         <div className="terminal-panel">
// //           <div className="terminal-header">
// //             <span>Terminal Output</span>
// //             <button onClick={() => setTerminalLogs([])} className="btn-clear">Clear</button>
// //           </div>
// //           <div className="terminal-content">
// //             {terminalLogs.length === 0 ? (
// //               <div className="terminal-empty">Waiting for actions...</div>
// //             ) : (
// //               terminalLogs.map((log, idx) => (
// //                 <div key={idx} className={`terminal-line ${log.type.toLowerCase()}`}>
// //                   <span className="terminal-timestamp">[{log.timestamp}]</span>
// //                   <span className="terminal-type">[{log.type}]</span>
// //                   <span className="terminal-message">{log.message}</span>
// //                 </div>
// //               ))
// //             )}
// //           </div>
// //         </div>
// //       </div>

// //       {/* Configuration Table */}
// //       {configurations.length > 0 && (
// //         <div className="config-table-container">
// //           <h2>📊 Configurations</h2>
// //           <div className="table-wrapper">
// //             <table className="config-table">
// //                 <thead>
// //                 <tr>
// //                   <th>ID</th>
// //                   <th>Environment</th>
// //                   <th>Database</th>
// //                   <th>Host</th>
// //                   <th>Username</th>
// //                   <th>Password</th>
// //                   <th>Actions</th>
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {configurations.map(config => (
// //                   <tr key={config.id}>
// //                     <td>{config.id}</td>
// //                     <td><span className="env-badge">{config.environment}</span></td>
// //                     <td>{config.database_name}</td>
// //                     <td>{config.host}</td>
// //                     <td>{config.username}</td>
// //                     <td>{config.password}</td>
// //                     <td>
// //                       <button 
// //                         onClick={() => setSelectedConfig(config)}
// //                         className="btn-select"
// //                       >
// //                         Select
// //                       </button>
// //                     </td>
// //                   </tr>
// //                 ))}
// //               </tbody>
// //             </table>
// //           </div>
// //         </div>
// //       )}

// //       {/* Execution Logs */}
// //       {executionLogs.length > 0 && (
// //         <div className="logs-container">
// //           <h2>📜 Recent Execution Logs</h2>
// //           <div className="logs-list">
// //             {executionLogs.map(log => (
// //               <div key={log.id} className="log-item">
// //                 <div className="log-header">
// //                   <span className="log-action">{log.action}</span>
// //                   <span className="log-time">{new Date(log.timestamp).toLocaleString()}</span>
// //                 </div>
// //                 <div className="log-details">
// //                   {log.environment && <span>Env: {log.environment}</span>}
// //                   {log.database_name && <span>DB: {log.database_name}</span>}
// //                   {log.username && <span>User: {log.username}</span>}
// //                 </div>
// //                 {log.details && <div className="log-message">{log.details}</div>}
// //               </div>
// //             ))}
// //           </div>
// //         </div>
// //       )}
// //     </div>
// //   )
// // }

// // export default App