const {MongoMemoryReplSet}=require("mongodb-memory-server")
MongoMemoryReplSet.create({replSet:{count:1}}).then(rs=>{require('fs').writeFileSync('/tmp/mongouri',rs.getUri())})
