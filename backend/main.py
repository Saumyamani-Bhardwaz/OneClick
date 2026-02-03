from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List
import sqlite3
from datetime import datetime
import json

app = FastAPI(title="Configuration POC API")

# CORS middleware for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Database setup
DB_PATH = "config_database.db"

def init_db():
    """Initialize the database with sample configuration data"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Create configurations table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS configurations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            environment TEXT NOT NULL,
            database_name TEXT NOT NULL,
            host TEXT NOT NULL,
            username TEXT NOT NULL,
            password TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # Create execution logs table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS execution_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            config_id INTEGER,
            action TEXT NOT NULL,
            details TEXT,
            user_name TEXT NOT NULL,
            timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (config_id) REFERENCES configurations(id)
        )
    """)
    
    # Create users table for logged in users
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS active_users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_name TEXT UNIQUE NOT NULL,
            login_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # Create queries table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS queries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            database_name TEXT NOT NULL,
            query_name TEXT NOT NULL,
            query_text TEXT NOT NULL,
            created_by TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # Sample configurations for all VAPPs (1-30) with all 4 databases
    sample_configs = []
    
    # Configuration templates for each database
    db_configs = {
        'ENS': {
            'host': 'inlnqw6959',
            'username': 'tlgwrk1',
            'password': 'ENSAPP{vapp_num}'
        },
        'ABP': {
            'host': 'inlnqw6960',
            'username': 'abpwrk1',
            'password': 'ABP{vapp_num}ABP'
        },
        'OMS': {
            'host': 'inlnqw6961',
            'username': 'omswrk1',
            'password': 'OMS{vapp_num}APP'
        },
        'CRM': {
            'host': 'inlnqw6962',
            'username': 'crmwrk1',
            'password': 'CRM{vapp_num}APP'
        }
    }
    
    # Generate configurations for VAPP1 to VAPP30
    for vapp_num in range(1, 31):
        vapp_name = f'VAPP{vapp_num}'
        for db_name, config in db_configs.items():
            sample_configs.append((
                vapp_name,
                db_name,
                config['host'],
                config['username'],
                config['password'].format(vapp_num=vapp_num)
            ))
    
    cursor.executemany("""
        INSERT OR IGNORE INTO configurations (environment, database_name, host, username, password)
        VALUES (?, ?, ?, ?, ?)
    """, sample_configs)
    
    # Add sample queries
    sample_queries = [
        ('ENS', 'Get All Users', 'SELECT * FROM users', 'admin'),
        ('ABP', 'Check Balance', 'SELECT account_id, balance FROM accounts', 'admin'),
        ('OMS', 'Order Status', 'SELECT order_id, status FROM orders WHERE status = "pending"', 'admin'),
        ('CRM', 'Customer Info', 'SELECT customer_id, name, email FROM customers', 'admin'),
    ]
    
    cursor.executemany("""
        INSERT OR IGNORE INTO queries (database_name, query_name, query_text, created_by)
        VALUES (?, ?, ?, ?)
    """, sample_queries)
    
    conn.commit()
    conn.close()

# Initialize database on startup
init_db()

# Models
class ConfigQuery(BaseModel):
    environment: Optional[str] = None
    database_name: Optional[str] = None

class ExecuteAction(BaseModel):
    config_id: int
    action: str
    details: Optional[str] = None
    user_name: str  # Add this

class LoginUser(BaseModel):
    user_name: str

class AddDatabase(BaseModel):
    environment: str
    database_name: str
    host: str
    username: str
    password: str
    added_by: str

class AddQuery(BaseModel):
    database_name: str
    query_name: str
    query_text: str
    created_by: str

@app.get("/")
def read_root():
    return {"message": "Configuration POC API - Running", "version": "1.0"}
@app.post("/api/login")
def login_user(user: LoginUser):
    """Login user"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("""
        INSERT OR REPLACE INTO active_users (user_name, login_time, last_active)
        VALUES (?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    """, (user.user_name,))
    
    conn.commit()
    conn.close()
    
    return {"success": True, "message": f"Welcome {user.user_name}!"}

@app.post("/api/logout")
def logout_user(user: LoginUser):
    """Logout user"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("DELETE FROM active_users WHERE user_name = ?", (user.user_name,))
    
    conn.commit()
    conn.close()
    
    return {"success": True, "message": "Logged out successfully"}

@app.get("/api/active-users")
def get_active_users():
    """Get all logged in users"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT user_name, login_time, last_active 
        FROM active_users 
        ORDER BY login_time DESC
    """)
    
    columns = [description[0] for description in cursor.description]
    users = [dict(zip(columns, row)) for row in cursor.fetchall()]
    
    conn.close()
    return {"users": users, "count": len(users)}

@app.post("/api/heartbeat")
def user_heartbeat(user: LoginUser):
    """Update user last active time"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("""
        UPDATE active_users 
        SET last_active = CURRENT_TIMESTAMP 
        WHERE user_name = ?
    """, (user.user_name,))
    
    conn.commit()
    conn.close()
    
    return {"success": True}

@app.get("/api/environments")
def get_environments():
    """Get all unique environments"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("SELECT DISTINCT environment FROM configurations ORDER BY environment")
    environments = [row[0] for row in cursor.fetchall()]
    conn.close()
    return {"environments": environments}

@app.get("/api/databases")
def get_databases(environment: str):
    """Get databases for a specific environment"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        SELECT DISTINCT database_name 
        FROM configurations 
        WHERE environment = ? 
        ORDER BY database_name
    """, (environment,))
    databases = [row[0] for row in cursor.fetchall()]
    conn.close()
    return {"databases": databases}

@app.get("/api/products")
def get_products(environment: str, product_group: str):
    """Get products for a specific environment and product group"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        SELECT DISTINCT product_name 
        FROM configurations 
        WHERE environment = ? AND product_group = ?
        ORDER BY product_name
    """, (environment, product_group))
    products = [row[0] for row in cursor.fetchall()]
    conn.close()
    return {"products": products}

@app.get("/api/configurations")
def get_configurations(
    environment: Optional[str] = None,
    database_name: Optional[str] = None
):
    """Get configurations based on filters"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    query = "SELECT * FROM configurations WHERE 1=1"
    params = []
    
    if environment:
        query += " AND environment = ?"
        params.append(environment)
    if database_name:
        query += " AND database_name = ?"
        params.append(database_name)
    
    query += " ORDER BY environment, database_name"
    
    cursor.execute(query, params)
    columns = [description[0] for description in cursor.description]
    results = [dict(zip(columns, row)) for row in cursor.fetchall()]
    
    conn.close()
    return {"configurations": results, "count": len(results)}

@app.get("/api/configuration/{config_id}")
def get_configuration_by_id(config_id: int):
    """Get a specific configuration by ID"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM configurations WHERE id = ?", (config_id,))
    result = cursor.fetchone()
    
    if not result:
        conn.close()
        raise HTTPException(status_code=404, detail="Configuration not found")
    
    columns = [description[0] for description in cursor.description]
    config = dict(zip(columns, result))
    conn.close()
    
    return {"configuration": config}

@app.get("/api/queries")
def get_queries(database_name: Optional[str] = None):
    """Get all queries or queries for a specific database"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    if database_name:
        cursor.execute("""
            SELECT * FROM queries 
            WHERE database_name = ? 
            ORDER BY created_at DESC
        """, (database_name,))
    else:
        cursor.execute("SELECT * FROM queries ORDER BY created_at DESC")
    
    columns = [description[0] for description in cursor.description]
    queries = [dict(zip(columns, row)) for row in cursor.fetchall()]
    
    conn.close()
    return {"queries": queries, "count": len(queries)}

@app.post("/api/add-query")
def add_query(query: AddQuery):
    """Add new query"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    try:
        cursor.execute("""
            INSERT INTO queries (database_name, query_name, query_text, created_by)
            VALUES (?, ?, ?, ?)
        """, (query.database_name, query.query_name, query.query_text, query.created_by))
        
        conn.commit()
        new_id = cursor.lastrowid
        conn.close()
        
        return {
            "success": True,
            "message": "Query added successfully",
            "id": new_id
        }
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/api/add-database")
def add_database(db: AddDatabase):
    """Add new database configuration"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    try:
        cursor.execute("""
            INSERT INTO configurations (environment, database_name, host, username, password)
            VALUES (?, ?, ?, ?, ?)
        """, (db.environment, db.database_name, db.host, db.username, db.password))
        
        conn.commit()
        new_id = cursor.lastrowid
        conn.close()
        
        return {
            "success": True, 
            "message": f"Database {db.database_name} added successfully",
            "id": new_id
        }
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=400, detail=str(e))
    
@app.post("/api/validate")
def validate_configuration(query: ConfigQuery):
    """Validate if configuration exists in database"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    conditions = []
    params = []
    
    if query.environment:
        conditions.append("environment = ?")
        params.append(query.environment)
    if query.database_name:
        conditions.append("database_name = ?")
        params.append(query.database_name)
    
    if not conditions:
        conn.close()
        raise HTTPException(status_code=400, detail="No query parameters provided")
    
    query_str = f"SELECT * FROM configurations WHERE {' AND '.join(conditions)}"
    cursor.execute(query_str, params)
    result = cursor.fetchone()
    
    if result:
        columns = [description[0] for description in cursor.description]
        config = dict(zip(columns, result))
        conn.close()
        return {
            "valid": True,
            "message": "Configuration found in database",
            "configuration": config
        }
    else:
        conn.close()
        return {
            "valid": False,
            "message": "Configuration not found in database",
            "configuration": None
        }

@app.post("/api/execute")
def execute_action(action: ExecuteAction):
    """Execute an action on a configuration and log it"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Verify config exists
    cursor.execute("SELECT * FROM configurations WHERE id = ?", (action.config_id,))
    config = cursor.fetchone()
    
    if not config:
        conn.close()
        raise HTTPException(status_code=404, detail="Configuration not found")
    
    # Log the execution with user name
    cursor.execute("""
        INSERT INTO execution_logs (config_id, action, details, user_name)
        VALUES (?, ?, ?, ?)
    """, (action.config_id, action.action, action.details, action.user_name))
    
    log_id = cursor.lastrowid
    conn.commit()
    
    # Get the log entry
    cursor.execute("SELECT * FROM execution_logs WHERE id = ?", (log_id,))
    log_result = cursor.fetchone()
    columns = [description[0] for description in cursor.description]
    log_entry = dict(zip(columns, log_result))
    
    conn.close()
    
    return {
        "success": True,
        "message": f"Action '{action.action}' executed successfully",
        "log": log_entry,
        "terminal_output": f"""
╔════════════════════════════════════════════════════════════╗
║ API REQUEST RAISED - {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}              ║
╚════════════════════════════════════════════════════════════╝

[USER] {action.user_name}
[INFO] Action: {action.action}
[INFO] Config ID: {action.config_id}
[INFO] Environment: {config[1]}
[INFO] Database: {config[2]}
[INFO] Host: {config[3]}
[INFO] Username: {config[4]}
[INFO] Connecting to: {config[4]}@{config[3]}
[SUCCESS] API Request sent successfully
[SUCCESS] Connection established
{f'[DETAILS] {action.details}' if action.details else ''}
        """.strip()
    }

@app.get("/api/logs")
def get_execution_logs(limit: int = 50):
    """Get recent execution logs"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT l.*, c.environment, c.database_name, c.username, c.host
        FROM execution_logs l
        LEFT JOIN configurations c ON l.config_id = c.id
        ORDER BY l.timestamp DESC
        LIMIT ?
    """, (limit,))
    
    columns = [description[0] for description in cursor.description]
    logs = [dict(zip(columns, row)) for row in cursor.fetchall()]
    
    conn.close()
    return {"logs": logs, "count": len(logs)}

@app.get("/api/stats")
def get_stats():
    """Get database statistics"""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("SELECT COUNT(DISTINCT environment) FROM configurations")
    total_envs = cursor.fetchone()[0]
    
    cursor.execute("SELECT COUNT(*) FROM execution_logs")
    total_logs = cursor.fetchone()[0]
    
    # User-wise execution count
    cursor.execute("""
        SELECT user_name, COUNT(*) as count 
        FROM execution_logs 
        GROUP BY user_name
        ORDER BY count DESC
    """)
    user_executions = [{"user": row[0], "count": row[1]} for row in cursor.fetchall()]
    #code
    cursor.execute("""
        SELECT environment, COUNT(*) as count 
        FROM configurations 
        GROUP BY environment
    """)
    env_breakdown = [{"environment": row[0], "count": row[1]} for row in cursor.fetchall()]
    
    conn.close()
    
    return {
        "total_environments": total_envs,
        "total_executions": total_logs,
        "user_executions": user_executions,
        "environment_breakdown": env_breakdown
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)